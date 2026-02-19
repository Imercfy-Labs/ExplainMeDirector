import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { updateJobStatus, JOB_STATUS } from "../lib/jobs";
import { VersionStatus } from "@explainme/shared";
import { convertGsUrlToPublic } from "../lib/storage";
import { FieldValue } from "firebase-admin/firestore";

interface RenderCompleteRequest {
  packageId: string;
  version: number;
  jobId?: string;
  mp4Path?: string;
  vttPath?: string;
  thumbPath?: string;
  durationMs?: number;
  resolution?: string;
  fps?: number;
  videoCodec?: string;
  audioCodec?: string;
}

export async function renderComplete(
  request: CallableRequest<RenderCompleteRequest>,
): Promise<{ ok: boolean; status: string }> {
  try {
    // This function can be called by render worker (service account) or internally
    // For service account calls, verifyCallableAuth will handle it
    // For internal calls, we can skip auth check
    let auth;
    try {
      auth = await verifyCallableAuth(request);
    } catch {
      // Allow internal/service account calls without user auth
      auth = { uid: "system", role: undefined };
    }

    const { packageId, version, jobId, mp4Path, vttPath, thumbPath, durationMs, resolution, fps, videoCodec, audioCodec } = request.data;

    if (!packageId || !version) {
      throw new HttpsError("invalid-argument", "Missing required fields: packageId, version");
    }

    const { ref } = await getVersionDoc(packageId, version);

    // Convert gs:// paths to public URLs
    const previewMp4Url = mp4Path ? convertGsUrlToPublic(mp4Path) : null;
    const captionsVttUrl = vttPath ? convertGsUrlToPublic(vttPath) : null;
    const thumbnailUrl = thumbPath ? convertGsUrlToPublic(thumbPath) : null;

    const now = new Date();
    await ref.update({
      status: VersionStatus.PUBLISHED,
      previewMp4Url,
      captionsVttUrl,
      thumbnailUrl,
      renderMeta: {
        durationMs: durationMs ?? null,
        resolution: resolution ?? "1280x720",
        fps: fps ?? 30,
        videoCodec: videoCodec ?? "h264",
        audioCodec: audioCodec ?? "aac",
      },
      updatedAt: now,
      auditLog: FieldValue.arrayUnion({
        at: now,
        by: auth.uid || "render-worker",
        action: "render-complete",
        details: {
          mp4Path: mp4Path ?? null,
          vttPath: vttPath ?? null,
          thumbPath: thumbPath ?? null,
          durationMs: durationMs ?? null,
        },
      }),
    });

    // Update job status if jobId provided
    if (jobId) {
      await updateJobStatus(packageId, version, jobId, JOB_STATUS.SUCCEEDED, {
        progressPct: 100,
        logMessage: "Render completed successfully.",
      });
    }

    return { ok: true, status: VersionStatus.PUBLISHED };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[renderComplete] internal error:", error);
    throw new HttpsError("internal", `Render complete failed: ${message}`);
  }
}
