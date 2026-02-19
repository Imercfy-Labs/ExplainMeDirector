import { Request, Response } from "express";
import { getVersionDoc } from "../lib/firestore";
import { updateJobStatus, JOB_STATUS } from "../lib/jobs";
import { generateDirectorJson, repairDirectorJson } from "../lib/gemini";
import { normalizeDirectorJson, validateDirector } from "../lib/validation";
import { VersionStatus } from "@explainme/shared";
import { FieldValue } from "firebase-admin/firestore";

interface GenerateDirectorPayload {
  packageId: string;
  version: number;
  jobId: string;
  subject: string;
  grade: number;
  lessonTitle: string;
  conceptTitle: string;
  language: string;
  targetDurationSec: number;
  conceptText: string;
}

export async function generateDirectorWorker(req: Request, res: Response): Promise<void> {
  console.error("[generateDirectorWorker] Worker invoked", {
    method: req.method,
    url: req.url,
    headers: {
      "content-type": req.headers["content-type"],
      "content-length": req.headers["content-length"],
    },
    bodyKeys: req.body ? Object.keys(req.body) : [],
    timestamp: new Date().toISOString(),
  });

  try {
    const payload: GenerateDirectorPayload = req.body;

    console.error("[generateDirectorWorker] Processing payload", {
      jobId: payload?.jobId,
      packageId: payload?.packageId,
      version: payload?.version,
      hasSubject: !!payload?.subject,
      hasConceptText: !!payload?.conceptText,
    });

    if (!payload.packageId || !payload.version || !payload.jobId || !payload.subject || !payload.grade || !payload.lessonTitle || !payload.conceptTitle || !payload.language || !payload.targetDurationSec || !payload.conceptText) {
      const missingFields = [];
      if (!payload.packageId) missingFields.push("packageId");
      if (!payload.version) missingFields.push("version");
      if (!payload.jobId) missingFields.push("jobId");
      if (!payload.subject) missingFields.push("subject");
      if (!payload.grade) missingFields.push("grade");
      if (!payload.lessonTitle) missingFields.push("lessonTitle");
      if (!payload.conceptTitle) missingFields.push("conceptTitle");
      if (!payload.language) missingFields.push("language");
      if (!payload.targetDurationSec) missingFields.push("targetDurationSec");
      if (!payload.conceptText) missingFields.push("conceptText");
      
      console.error("[generateDirectorWorker] Missing required fields", { missingFields });
      res.status(400).json({ error: "Missing required fields", missingFields });
      return;
    }

    const { ref, data } = await getVersionDoc(payload.packageId, payload.version);
    
    // Verify status is still DRAFT
    if (data.status !== VersionStatus.DRAFT) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: "Version status is not DRAFT",
      });
      res.status(400).json({ error: "Version status is not DRAFT" });
      return;
    }

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Generating Director JSON with Gemini...",
      progressPct: 10,
    });

    // Generate Director JSON
    let directorJson: Record<string, unknown> = normalizeDirectorJson(
      await generateDirectorJson({
        subject: payload.subject,
        grade: payload.grade,
        lessonTitle: payload.lessonTitle,
        conceptTitle: payload.conceptTitle,
        language: payload.language,
        targetDurationSec: payload.targetDurationSec,
        conceptText: payload.conceptText,
      }),
    );

    if (!directorJson.globalRules || typeof directorJson.globalRules !== "object") {
      directorJson.globalRules = {};
    }

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Validating Director JSON...",
      progressPct: 50,
    });

    let validation = validateDirector(directorJson);

    // Repair if Ajv errors exist
    if (validation.ajvErrors.length > 0) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
        logMessage: `Repairing Director JSON (${validation.ajvErrors.length} Ajv errors)...`,
        progressPct: 70,
      });

      directorJson = normalizeDirectorJson(
        await repairDirectorJson(
          {
            subject: payload.subject,
            grade: payload.grade,
            lessonTitle: payload.lessonTitle,
            conceptTitle: payload.conceptTitle,
            language: payload.language,
            targetDurationSec: payload.targetDurationSec,
            conceptText: payload.conceptText,
          },
          validation.ajvErrors,
        ),
      );
      validation = validateDirector(directorJson);
    }

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Saving Director JSON to Firestore...",
      progressPct: 90,
    });

    const now = new Date();
    await ref.update({
      directorJson,
      validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
      status: VersionStatus.NEEDS_REVIEW,
      updatedAt: now,
      auditLog: FieldValue.arrayUnion({
        at: now,
        by: "system",
        action: "generate-director",
        details: { jobId: payload.jobId },
      }),
    });

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.SUCCEEDED, {
      progressPct: 100,
      logMessage: "Director JSON generated and saved.",
    });

    console.error("[generateDirectorWorker] Job completed successfully", {
      jobId: payload.jobId,
      packageId: payload.packageId,
      version: payload.version,
      segmentsCount: (directorJson.segments as unknown[])?.length || 0,
    });

    res.status(200).json({ ok: true, directorJson, validation });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : undefined;
    
    console.error("[generateDirectorWorker] Worker error", {
      error: message,
      stack,
      jobId: req.body?.jobId,
      packageId: req.body?.packageId,
      version: req.body?.version,
    });

    if (req.body?.jobId && req.body?.packageId && req.body?.version) {
      try {
        await updateJobStatus(req.body.packageId, req.body.version, req.body.jobId, JOB_STATUS.FAILED, {
          error: message,
        });
      } catch (updateError) {
        console.error("[generateDirectorWorker] Failed to update job status", {
          error: updateError instanceof Error ? updateError.message : String(updateError),
          jobId: req.body.jobId,
        });
      }
    }
    res.status(500).json({ error: message });
  }
}
