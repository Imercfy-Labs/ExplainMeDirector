import { Request, Response } from "express";
import { getVersionDoc } from "../lib/firestore";
import { updateJobStatus, JOB_STATUS } from "../lib/jobs";
import type { DirectorJson } from "@explainme/shared";

interface RenderPayload {
  packageId: string;
  version: number;
  jobId: string;
  profile: "draft_low" | "publish_high";
}

export async function renderWorker(req: Request, res: Response): Promise<void> {
  try {
    const payload: RenderPayload = req.body;

    if (!payload.packageId || !payload.version || !payload.jobId || !payload.profile) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }

    const { data } = await getVersionDoc(payload.packageId, payload.version);
    const directorJson = (data.directorJson as DirectorJson) ?? null;

    if (!directorJson || !Array.isArray(directorJson.segments)) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: "No director JSON found",
      });
      res.status(400).json({ error: "No director JSON found" });
      return;
    }

    // Verify all segments have images and audio
    const missingAssets = directorJson.segments.filter(
      (seg) => !seg.imageUrl || !seg.audioUrl,
    );
    if (missingAssets.length > 0) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: `Segments missing images or audio: ${missingAssets.map((s) => s.segmentId).join(", ")}`,
      });
      res.status(400).json({ error: "Some segments are missing images or audio" });
      return;
    }

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Calling Cloud Run renderer service...",
      progressPct: 10,
    });

    // Call Cloud Run renderer service
    const rendererServiceUrl = process.env.RENDERER_SERVICE_URL;
    if (!rendererServiceUrl) {
      throw new Error("RENDERER_SERVICE_URL environment variable not set");
    }

    const renderResponse = await fetch(`${rendererServiceUrl}/render`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        packageId: payload.packageId,
        version: payload.version,
        directorJson,
      }),
    });

    if (!renderResponse.ok) {
      const errorText = await renderResponse.text();
      throw new Error(`Renderer service error: ${renderResponse.status} ${renderResponse.statusText} - ${errorText}`);
    }

    const renderResult = await renderResponse.json();

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Render completed, updating version status...",
      progressPct: 90,
    });

    // Call render-complete function via HTTP
    const projectId = process.env.FIREBASE_PROJECT_ID || "explainmedirector";
    const region = process.env.FUNCTION_REGION || "us-east4";
    const renderCompleteUrl = process.env.FUNCTIONS_EMULATOR === "true"
      ? `http://localhost:5001/${projectId}/${region}/renderCompleteCallable`
      : `https://${region}-${projectId}.cloudfunctions.net/renderCompleteCallable`;

    await fetch(renderCompleteUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: {
          packageId: payload.packageId,
          version: payload.version,
          jobId: payload.jobId,
          mp4Path: renderResult.mp4Path,
          vttPath: renderResult.vttPath,
          thumbPath: renderResult.thumbPath,
          durationMs: renderResult.durationMs,
          resolution: renderResult.resolution,
          fps: renderResult.fps,
          videoCodec: renderResult.videoCodec,
          audioCodec: renderResult.audioCodec,
        },
      }),
    });

    res.status(200).json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (req.body?.jobId && req.body?.packageId && req.body?.version) {
      await updateJobStatus(req.body.packageId, req.body.version, req.body.jobId, JOB_STATUS.FAILED, {
        error: message,
      });
    }
    res.status(500).json({ error: message });
  }
}
