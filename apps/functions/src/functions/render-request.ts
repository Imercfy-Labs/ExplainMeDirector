import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { createJob, generateJobId, JOB_STATUS } from "../lib/jobs";
import { createCloudTask, getWorkerUrl } from "../lib/cloud-tasks";
import { VersionStatus } from "@explainme/shared";

interface RenderRequestRequest {
  packageId: string;
  version: number;
  profile: "draft_low" | "publish_high";
}

export async function renderRequest(
  request: CallableRequest<RenderRequestRequest>,
): Promise<{ ok: boolean; jobId: string }> {
  try {
    const auth = await verifyCallableAuth(request);
    
    // Check role: creator or admin
    if (auth.role && auth.role !== "creator" && auth.role !== "admin") {
      throw new HttpsError("permission-denied", "Only creators and admins can request render");
    }

    const { packageId, version, profile } = request.data;

    if (!packageId || !version || !profile) {
      throw new HttpsError("invalid-argument", "Missing required fields: packageId, version, profile");
    }

    // Verify version exists and is APPROVED (or RENDERING for retry)
    const { ref, data } = await getVersionDoc(packageId, version);
    const status = data.status as string;
    if (status !== VersionStatus.APPROVED && status !== VersionStatus.RENDERING) {
      throw new HttpsError("failed-precondition", "Only APPROVED or RENDERING versions can be rendered");
    }

    // Create job
    const jobId = generateJobId("render");
    await createJob(packageId, version, jobId, "RENDER", JOB_STATUS.QUEUED);

    // Update version status to RENDERING BEFORE dispatching the task
    // (In emulator mode, createCloudTask is synchronous and the worker
    // may set status=PUBLISHED before we get back here, causing a race.)
    await ref.update({
      status: VersionStatus.RENDERING,
      updatedAt: new Date(),
    });

    // Create Cloud Task
    const queueName = process.env.CLOUD_TASKS_QUEUE_RENDER || "render-queue";
    const workerUrl = getWorkerUrl("renderWorkerHandler");
  
    await createCloudTask(queueName, {
      packageId,
      version,
      jobId,
      profile,
    }, workerUrl);

    return { ok: true, jobId };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[renderRequest] internal error:", error);
    throw new HttpsError("internal", `Render request failed: ${message}`);
  }
}
