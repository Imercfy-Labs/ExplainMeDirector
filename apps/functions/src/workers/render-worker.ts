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
  // #region agent log
  const fs = require('fs');
  const path = require('path');
  const possibleLogPaths = [
    path.resolve(__dirname, '../../../../debug-2cdf4d.log'),
    path.resolve(__dirname, '../../../../../debug-2cdf4d.log'),
    path.join(process.cwd(), 'debug-2cdf4d.log'),
    path.join(process.cwd(), '../../debug-2cdf4d.log'),
  ];
  const logLine = JSON.stringify({ sessionId: '2cdf4d', location: 'render-worker.ts:renderWorker', message: 'renderWorker called', data: { body: req.body }, timestamp: Date.now(), hypothesisId: 'D,E' }) + '\n';
  for (const logPath of possibleLogPaths) {
    try { fs.appendFileSync(logPath, logLine, 'utf8'); break; } catch (e) {}
  }
  // #endregion
  
  try {
    const payload: RenderPayload = req.body;

    if (!payload.packageId || !payload.version || !payload.jobId || !payload.profile) {
      // #region agent log
      const logLine2 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-worker.ts:renderWorker', message: 'Missing required fields', data: { payload }, timestamp: Date.now(), hypothesisId: 'E' }) + '\n';
      for (const logPath of possibleLogPaths) {
        try { fs.appendFileSync(logPath, logLine2, 'utf8'); break; } catch (e) {}
      }
      // #endregion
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

    // Verify all segments have images (audio is optional - TTS will be generated if missing)
    const missingImages = directorJson.segments.filter(
      (seg) => !seg.imageUrl,
    );
    if (missingImages.length > 0) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: `Segments missing images: ${missingImages.map((s) => s.segmentId).join(", ")}`,
      });
      res.status(400).json({ error: "Some segments are missing images" });
      return;
    }

    // Call Cloud Run renderer service (or use stub if not configured)
    const rendererServiceUrl = process.env.RENDERER_SERVICE_URL;
    
    // Log configuration mode clearly
    if (rendererServiceUrl) {
      console.log(`[Render Worker] Using Cloud Run mode - Service URL: ${rendererServiceUrl}`);
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
        logMessage: `Starting render (Cloud Run: ${rendererServiceUrl})...`,
        progressPct: 10,
      });
    } else {
      console.log(`[Render Worker] Using STUB mode - RENDERER_SERVICE_URL not set`);
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
        logMessage: "Starting render (stub mode)...",
        progressPct: 10,
      });
    }
    
    // #region agent log
    const logLine3 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-worker.ts:renderWorker', message: 'Checking RENDERER_SERVICE_URL', data: { rendererServiceUrl: rendererServiceUrl || 'NOT SET', jobId: payload.jobId }, timestamp: Date.now(), hypothesisId: 'E' }) + '\n';
    for (const logPath of possibleLogPaths) {
      try { fs.appendFileSync(logPath, logLine3, 'utf8'); break; } catch (e) {}
    }
    // #endregion
    
    let renderResult: {
      mp4Path?: string;
      vttPath?: string;
      thumbPath?: string;
      durationMs?: number;
      resolution?: string;
      fps?: number;
      videoCodec?: string;
      audioCodec?: string;
    };

    if (!rendererServiceUrl) {
      // Stub mode: simulate rendering with delay
      console.log(`[Render Worker] STUB MODE: Simulating render for job ${payload.jobId}`);
      // #region agent log
      const logLine4 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-worker.ts:renderWorker', message: 'Using stub render mode', data: { jobId: payload.jobId }, timestamp: Date.now(), hypothesisId: 'E' }) + '\n';
      for (const logPath of possibleLogPaths) {
        try { fs.appendFileSync(logPath, logLine4, 'utf8'); break; } catch (e) {}
      }
      // #endregion
      
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
        logMessage: "Stub render: waiting 5 seconds...",
        progressPct: 50,
      });
      
      // Wait 5 seconds (stub delay)
      await new Promise(resolve => setTimeout(resolve, 5000));
      
      // Use stub URLs
      const stubMp4Url = process.env.STUB_PREVIEW_MP4_URL || 'http://localhost:3000/test-video.mp4';
      const stubVttUrl = process.env.STUB_CAPTIONS_VTT_URL || null;
      
      renderResult = {
        mp4Path: stubMp4Url,
        vttPath: stubVttUrl || undefined,
        thumbPath: undefined,
        durationMs: 32000,
        resolution: '1280x720',
        fps: 30,
        videoCodec: 'h264',
        audioCodec: 'aac',
      };
      console.log(`[Render Worker] STUB MODE: Render simulation completed for job ${payload.jobId}`);
    } else {
      // Real renderer service mode
      console.log(`[Render Worker] CLOUD RUN MODE: Calling renderer service at ${rendererServiceUrl}/render`);
      console.log(`[Render Worker] Request payload: packageId=${payload.packageId}, version=${payload.version}, segments=${directorJson.segments.length}`);
      
      // Add timeout to prevent indefinite hangs (5 minutes timeout)
      const RENDER_TIMEOUT_MS = 300000; // 5 minutes
      console.log(`[Render Worker] Starting render with ${RENDER_TIMEOUT_MS}ms timeout (${RENDER_TIMEOUT_MS / 60000} minutes)`);
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        console.log(`[Render Worker] Timeout reached, aborting request...`);
        controller.abort();
      }, RENDER_TIMEOUT_MS);

      try {
        const renderResponse = await fetch(`${rendererServiceUrl}/render`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            packageId: payload.packageId,
            version: payload.version,
            directorJson,
          }),
          signal: controller.signal,
        });

        clearTimeout(timeoutId);

        if (!renderResponse.ok) {
          const errorText = await renderResponse.text();
          console.error(`[Render Worker] CLOUD RUN ERROR: ${renderResponse.status} ${renderResponse.statusText} - ${errorText}`);
          throw new Error(`Renderer service error: ${renderResponse.status} ${renderResponse.statusText} - ${errorText}`);
        }

        renderResult = await renderResponse.json();
        console.log(`[Render Worker] CLOUD RUN MODE: Render completed successfully for job ${payload.jobId}`);
        console.log(`[Render Worker] Result: mp4Path=${renderResult.mp4Path}, duration=${renderResult.durationMs}ms`);
      } catch (error) {
        clearTimeout(timeoutId);
        if (error instanceof Error && error.name === 'AbortError') {
          const timeoutMinutes = RENDER_TIMEOUT_MS / 60000;
          console.error(`[Render Worker] CLOUD RUN TIMEOUT: Render request timed out after ${timeoutMinutes} minutes`);
          throw new Error(`Renderer service timeout after ${timeoutMinutes} minutes. The render may still be processing.`);
        }
        throw error;
      }
    }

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

    // #region agent log
    const logLine5 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-worker.ts:renderWorker', message: 'renderWorker completed successfully', data: { jobId: payload.jobId, hasMp4Path: !!renderResult.mp4Path }, timestamp: Date.now(), hypothesisId: 'E' }) + '\n';
    for (const logPath of possibleLogPaths) {
      try { fs.appendFileSync(logPath, logLine5, 'utf8'); break; } catch (e) {}
    }
    // #endregion
    
    res.status(200).json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    // #region agent log
    const logLine6 = JSON.stringify({ sessionId: '2cdf4d', location: 'render-worker.ts:renderWorker', message: 'renderWorker error', data: { jobId: req.body?.jobId, error: message }, timestamp: Date.now(), hypothesisId: 'E' }) + '\n';
    for (const logPath of possibleLogPaths) {
      try { fs.appendFileSync(logPath, logLine6, 'utf8'); break; } catch (e) {}
    }
    // #endregion
    
    if (req.body?.jobId && req.body?.packageId && req.body?.version) {
      await updateJobStatus(req.body.packageId, req.body.version, req.body.jobId, JOB_STATUS.FAILED, {
        error: message,
      });
    }
    res.status(500).json({ error: message });
  }
}
