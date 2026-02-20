import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { createJob, generateJobId, JOB_STATUS, updateJobStatus } from "../lib/jobs";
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
  // #region agent log
  const fs = require('fs');
  const path = require('path');
  const possibleLogPaths = [
    path.resolve(__dirname, '../../../../debug-2cdf4d.log'),
    path.resolve(__dirname, '../../../../../debug-2cdf4d.log'),
    path.join(process.cwd(), 'debug-2cdf4d.log'),
    path.join(process.cwd(), '../../debug-2cdf4d.log'),
  ];
  const logLine = JSON.stringify({ sessionId: '2cdf4d', location: 'render-request.ts:renderRequest', message: 'renderRequest called', data: { packageId: request.data?.packageId, version: request.data?.version, profile: request.data?.profile }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
  for (const logPath of possibleLogPaths) {
    try { fs.appendFileSync(logPath, logLine, 'utf8'); break; } catch (e) {}
  }
  // #endregion
  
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
    // #region agent log
    const logLine2 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-request.ts:renderRequest', message: 'Creating job', data: { jobId, packageId, version }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
    for (const logPath of possibleLogPaths) {
      try { fs.appendFileSync(logPath, logLine2, 'utf8'); break; } catch (e) {}
    }
    // #endregion
    await createJob(packageId, version, jobId, "RENDER", JOB_STATUS.QUEUED);

    // Update version status to RENDERING BEFORE dispatching the task
    // (In emulator mode, createCloudTask is synchronous and the worker
    // may set status=PUBLISHED before we get back here, causing a race.)
    await ref.update({
      status: VersionStatus.RENDERING,
      updatedAt: new Date(),
    });

    // Create Cloud Task (or call worker directly if Cloud Tasks unavailable)
    const queueName = process.env.CLOUD_TASKS_QUEUE_RENDER || "render-queue";
    const workerUrl = getWorkerUrl("renderWorkerHandler");
    const useDirectCall = process.env.USE_DIRECT_WORKER_CALL === "true" || !process.env.GOOGLE_APPLICATION_CREDENTIALS;
    
    // #region agent log
    const logLine3 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-request.ts:renderRequest', message: 'Dispatching render task', data: { queueName, workerUrl, jobId, useDirectCall, isEmulator: process.env.FUNCTIONS_EMULATOR === 'true' }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
    for (const logPath of possibleLogPaths) {
      try { fs.appendFileSync(logPath, logLine3, 'utf8'); break; } catch (e) {}
    }
    console.log(`[renderRequest] Dispatching render task: useDirectCall=${useDirectCall}, workerUrl=${workerUrl}, jobId=${jobId}`);
    // #endregion
  
    if (useDirectCall) {
      // Direct call mode: call worker immediately (for local development without Cloud Tasks)
      try {
        const workerPayload = { packageId, version, jobId, profile };
        // #region agent log
        const logLine4 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-request.ts:renderRequest', message: 'Calling worker directly', data: { workerUrl, payload: workerPayload }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
        for (const logPath of possibleLogPaths) {
          try { fs.appendFileSync(logPath, logLine4, 'utf8'); break; } catch (e) {}
        }
        console.log(`[renderRequest] Calling worker directly: ${workerUrl}`);
        // #endregion
        
        // Call worker directly (don't wait for completion to avoid timeout)
        fetch(workerUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(workerPayload),
        }).catch((err) => {
          console.error(`[renderRequest] Direct worker call failed:`, err);
          // Update job status to failed
          updateJobStatus(packageId, version, jobId, JOB_STATUS.FAILED, {
            error: `Worker call failed: ${err instanceof Error ? err.message : String(err)}`,
          }).catch(() => {});
        });
        
        // #region agent log
        const logLine5 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-request.ts:renderRequest', message: 'Worker called directly (async)', data: { jobId }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
        for (const logPath of possibleLogPaths) {
          try { fs.appendFileSync(logPath, logLine5, 'utf8'); break; } catch (e) {}
        }
        // #endregion
      } catch (directCallError) {
        const errorMsg = directCallError instanceof Error ? directCallError.message : String(directCallError);
        console.error(`[renderRequest] Direct worker call error:`, directCallError);
        throw new HttpsError("internal", `Failed to call worker directly: ${errorMsg}`);
      }
    } else {
      // Cloud Tasks mode
      let taskId: string;
      try {
        taskId = await createCloudTask(queueName, {
          packageId,
          version,
          jobId,
          profile,
        }, workerUrl);
        
        // #region agent log
        const logLine6 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-request.ts:renderRequest', message: 'Cloud Task created successfully', data: { jobId, taskId }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
        for (const logPath of possibleLogPaths) {
          try { fs.appendFileSync(logPath, logLine6, 'utf8'); break; } catch (e) {}
        }
        console.log(`[renderRequest] Cloud Task created: taskId=${taskId}`);
        // #endregion
      } catch (taskError) {
        const taskErrorMsg = taskError instanceof Error ? taskError.message : String(taskError);
        // #region agent log
        const logLine7 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-request.ts:renderRequest', message: 'Cloud Task creation failed', data: { jobId, error: taskErrorMsg }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
        for (const logPath of possibleLogPaths) {
          try { fs.appendFileSync(logPath, logLine7, 'utf8'); break; } catch (e) {}
        }
        console.error(`[renderRequest] Cloud Task creation failed:`, taskError);
        // #endregion
        throw new HttpsError("internal", `Failed to create Cloud Task: ${taskErrorMsg}`);
      }
    }

    return { ok: true, jobId };
  } catch (error) {
    // #region agent log
    const errorMsg = error instanceof Error ? error.message : String(error);
    const logLine5 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-request.ts:renderRequest', message: 'renderRequest error', data: { error: errorMsg }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
    for (const logPath of possibleLogPaths) {
      try { fs.appendFileSync(logPath, logLine5, 'utf8'); break; } catch (e) {}
    }
    // #endregion
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[renderRequest] internal error:", error);
    throw new HttpsError("internal", `Render request failed: ${message}`);
  }
}
