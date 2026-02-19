import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { createJob, generateJobId, JOB_STATUS } from "../lib/jobs";
import { createCloudTask, getWorkerUrl } from "../lib/cloud-tasks";
import { VersionStatus } from "@explainme/shared";

interface RegenerateSegmentRequest {
  packageId: string;
  version: number;
  segmentId: string;
  instruction: string;
}

export async function regenerateSegment(
  request: CallableRequest<RegenerateSegmentRequest>,
): Promise<{ ok: boolean; jobId: string }> {
  try {
    await verifyCallableAuth(request);
    const { packageId, version, segmentId, instruction } = request.data;

  if (!packageId || !version || !segmentId || !instruction) {
    throw new HttpsError("invalid-argument", "Missing required fields: packageId, version, segmentId, instruction");
  }

  // Verify version exists and is in correct status
  const { data } = await getVersionDoc(packageId, version);
  const status = data.status as string;
  if (status !== VersionStatus.DRAFT && status !== VersionStatus.NEEDS_REVIEW) {
    throw new HttpsError("failed-precondition", "Only DRAFT or NEEDS_REVIEW versions can regenerate segments");
  }

  // Create job
  const jobId = generateJobId("regen");
  await createJob(packageId, version, jobId, "SEGMENT_REGENERATE", JOB_STATUS.QUEUED);

  // Create Cloud Task
  const queueName = process.env.CLOUD_TASKS_QUEUE_REGENERATE_SEGMENT || "regenerate-segment-queue";
  const workerUrl = getWorkerUrl("regenerateSegmentWorkerHandler");
  
    await createCloudTask(queueName, {
      packageId,
      version,
      jobId,
      segmentId,
      instruction,
    }, workerUrl);

    return { ok: true, jobId };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[regenerateSegment] internal error:", error);
    throw new HttpsError("internal", `Regenerate segment failed: ${message}`);
  }
}
