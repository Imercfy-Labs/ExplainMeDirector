import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { createJob, generateJobId, JOB_STATUS } from "../lib/jobs";
import { createCloudTask, getWorkerUrl } from "../lib/cloud-tasks";

interface GenerateImageRequest {
  packageId: string;
  version: number;
  segmentId: string;
  prompt?: string;
}

export async function generateImage(
  request: CallableRequest<GenerateImageRequest>,
): Promise<{ ok: boolean; jobId: string }> {
  try {
    await verifyCallableAuth(request);
    const { packageId, version, segmentId, prompt } = request.data;

  if (!packageId || !version || !segmentId) {
    throw new HttpsError("invalid-argument", "Missing required fields: packageId, version, segmentId");
  }

  // Verify version exists
  await getVersionDoc(packageId, version);

  // Create job
  const jobId = generateJobId("img");
  await createJob(packageId, version, jobId, "IMAGE_GENERATE", JOB_STATUS.QUEUED);

  // Create Cloud Task
  const queueName = process.env.CLOUD_TASKS_QUEUE_GENERATE_IMAGE || "generate-image-queue";
  const workerUrl = getWorkerUrl("generateImageWorkerHandler");
  
    await createCloudTask(queueName, {
      packageId,
      version,
      jobId,
      segmentId,
      prompt: prompt || undefined,
    }, workerUrl);

    return { ok: true, jobId };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[generateImage] error:", message, error);
    if (/not found|Version .* not found/i.test(message)) {
      throw new HttpsError(
        "failed-precondition",
        "Version not found in Firestore. Save your draft from the Director page first so the version exists.",
      );
    }
    console.error("[generateImage] internal error:", error);
    throw new HttpsError("internal", `Image generation failed: ${message}`);
  }
}
