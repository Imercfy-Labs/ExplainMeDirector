import { Request, Response } from "express";
import { getVersionDoc } from "../lib/firestore";
import { updateJobStatus, JOB_STATUS } from "../lib/jobs";
import { generateDirectorJson } from "../lib/gemini";
import { normalizeDirectorJson, validateDirector } from "../lib/validation";
import { VersionStatus } from "@explainme/shared";
import type { DirectorJson } from "@explainme/shared";
import { FieldValue } from "firebase-admin/firestore";

interface RegenerateSegmentPayload {
  packageId: string;
  version: number;
  jobId: string;
  segmentId: string;
  instruction: string;
}

export async function regenerateSegmentWorker(req: Request, res: Response): Promise<void> {
  try {
    const payload: RegenerateSegmentPayload = req.body;

    if (!payload.packageId || !payload.version || !payload.jobId || !payload.segmentId || !payload.instruction) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }

    const { ref, data } = await getVersionDoc(payload.packageId, payload.version);
    const directorJson = (data.directorJson as DirectorJson) ?? null;

    if (!directorJson || !Array.isArray(directorJson.segments)) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: "No director JSON found. Generate director first.",
      });
      res.status(400).json({ error: "No director JSON found" });
      return;
    }

    const segment = directorJson.segments.find((s) => s.segmentId === payload.segmentId);
    if (!segment) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: `Segment ${payload.segmentId} not found`,
      });
      res.status(404).json({ error: "Segment not found" });
      return;
    }

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: `Regenerating segment ${payload.segmentId}...`,
    });

    // Generate new segment using Gemini
    const regeneratePrompt = `Regenerate the segment with segmentId "${payload.segmentId}" (role: ${segment.role}, duration: ${segment.durationSec}s). Instruction: ${payload.instruction}. Return only the updated segment JSON object with: segmentId, role, startHintSec, durationSec, shot, narrationText, and optionally subtitleText, visualPlan.`;
    
    const result = await generateDirectorJson({
      subject: "Regenerate",
      grade: directorJson.grade ?? 4,
      lessonTitle: "Segment",
      conceptTitle: payload.segmentId,
      language: directorJson.language ?? "en",
      targetDurationSec: segment.durationSec,
      conceptText: regeneratePrompt,
    });

    const regeneratedSegment = Array.isArray(result.segments) && result.segments.length > 0
      ? result.segments[0]
      : null;

    if (!regeneratedSegment || regeneratedSegment.segmentId !== payload.segmentId) {
      throw new Error("Gemini did not return a valid segment with matching segmentId");
    }

    // Update director JSON
    const updatedSegments = directorJson.segments.map((s) =>
      s.segmentId === payload.segmentId ? { ...regeneratedSegment, segmentId: payload.segmentId } : s,
    );
    const updatedDirectorJson = normalizeDirectorJson({
      ...directorJson,
      segments: updatedSegments,
    });
    const validation = validateDirector(updatedDirectorJson);

    const now = new Date();
    await ref.update({
      directorJson: updatedDirectorJson,
      validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
      status: VersionStatus.NEEDS_REVIEW,
      updatedAt: now,
      auditLog: FieldValue.arrayUnion({
        at: now,
        by: "system",
        action: "regenerate-segment",
        details: { jobId: payload.jobId, segmentId: payload.segmentId, instruction: payload.instruction },
      }),
    });

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.SUCCEEDED, {
      progressPct: 100,
      logMessage: `Segment ${payload.segmentId} regenerated.`,
    });

    res.status(200).json({ ok: true, segment: regeneratedSegment });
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
