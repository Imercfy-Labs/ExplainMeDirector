import { Request, Response } from "express";
import { getVersionDoc } from "../lib/firestore";
import { updateJobStatus, JOB_STATUS } from "../lib/jobs";
import { audioPath, uploadBuffer, getPublicUrl } from "../lib/storage";
import type { DirectorJson, DirectorSegment } from "@explainme/shared";

/** Per-segment TTS options (mirrors shared TtsOptions). */
interface SegmentTtsOptions {
  model?: string;
  voice?: string;
  languageCode?: string;
  stylePrompt?: string;
  speakingRate?: number;
  pitch?: number;
}
import { FieldValue } from "firebase-admin/firestore";
import { GoogleAuth } from "google-auth-library";

const GEMINI_TTS_DEFAULTS: Required<Omit<SegmentTtsOptions, "stylePrompt">> & { stylePrompt?: string } = {
  model: "gemini-2.5-flash-tts",
  voice: "Kore",
  languageCode: "en-US",
  speakingRate: 1.0,
  pitch: 0,
};

interface GenerateTtsPayload {
  packageId: string;
  version: number;
  jobId: string;
  segmentId: string;
  voice?: string;
  languageCode?: string;
  stylePrompt?: string;
  speakingRate?: number;
  pitch?: number;
  model?: string;
}

function resolveTtsOptions(
  payload: GenerateTtsPayload,
  segment: DirectorSegment | undefined
): {
  model: string;
  voice: string;
  languageCode: string;
  stylePrompt: string | undefined;
  speakingRate: number;
  pitch: number;
} {
  const fromSegment = segment?.ttsOptions as SegmentTtsOptions | undefined;
  // Ensure model is always set - handle undefined, null, and empty string cases
  const resolvedModel = payload.model ?? fromSegment?.model ?? GEMINI_TTS_DEFAULTS.model;
  return {
    model: resolvedModel || GEMINI_TTS_DEFAULTS.model, // Fallback for empty string edge case
    voice:
      payload.voice ?? fromSegment?.voice ?? GEMINI_TTS_DEFAULTS.voice,
    languageCode:
      payload.languageCode ?? fromSegment?.languageCode ?? GEMINI_TTS_DEFAULTS.languageCode,
    stylePrompt:
      payload.stylePrompt ?? fromSegment?.stylePrompt ?? undefined,
    speakingRate:
      payload.speakingRate ?? fromSegment?.speakingRate ?? GEMINI_TTS_DEFAULTS.speakingRate,
    pitch:
      payload.pitch ?? fromSegment?.pitch ?? GEMINI_TTS_DEFAULTS.pitch,
  };
}

async function synthesizeGeminiTts(
  text: string,
  options: {
    model: string;
    voice: string;
    languageCode: string;
    stylePrompt?: string;
    speakingRate: number;
    pitch: number;
  }
): Promise<Buffer> {
  const auth = new GoogleAuth({
    scopes: ["https://www.googleapis.com/auth/cloud-platform"],
  });
  const client = await auth.getClient();
  const tokenResponse = await (client as { getAccessToken?: () => Promise<{ token?: string | null }> }).getAccessToken?.();
  const token = tokenResponse?.token ?? null;
  if (!token) {
    throw new Error("Failed to get access token for Cloud TTS");
  }

  const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  const url = "https://texttospeech.googleapis.com/v1/text:synthesize";

  const body: Record<string, unknown> = {
    input: {
      text,
      ...(options.stylePrompt && options.stylePrompt.trim() ? { prompt: options.stylePrompt.trim() } : {}),
    },
    voice: {
      languageCode: options.languageCode,
      name: options.voice,
      model_name: options.model,
    },
    audioConfig: {
      audioEncoding: "MP3",
      speakingRate: options.speakingRate,
      pitch: options.pitch,
    },
  };

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    "Content-Type": "application/json",
  };
  if (projectId) {
    headers["x-goog-user-project"] = projectId;
  }

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Cloud TTS API error (${response.status}): ${errText}`);
  }

  const data = (await response.json()) as { audioContent?: string };
  if (!data.audioContent) {
    throw new Error("No audio content returned from TTS API");
  }

  return Buffer.from(data.audioContent, "base64");
}

export async function generateTtsWorker(req: Request, res: Response): Promise<void> {
  try {
    const payload: GenerateTtsPayload = req.body;

    if (!payload.packageId || !payload.version || !payload.jobId || !payload.segmentId) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }

    const { data, ref } = await getVersionDoc(payload.packageId, payload.version);
    const directorJson = (data.directorJson as DirectorJson) ?? null;

    if (!directorJson || !Array.isArray(directorJson.segments)) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: "No director JSON found",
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

    const narrationText = segment.narrationText || "";
    if (!narrationText) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: "No narration text found in segment",
      });
      res.status(400).json({ error: "No narration text found in segment" });
      return;
    }

    const ttsOptions = resolveTtsOptions(payload, segment);

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: `Generating TTS audio for segment (${ttsOptions.voice}, ${ttsOptions.languageCode})...`,
      progressPct: 10,
    });

    const audioBuffer = await synthesizeGeminiTts(narrationText, ttsOptions);

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Uploading audio to Firebase Storage...",
      progressPct: 60,
    });

    const storagePath = audioPath(payload.packageId, payload.version, payload.segmentId);
    await uploadBuffer(storagePath, audioBuffer, "audio/mpeg");

    const audioUrl = await getPublicUrl(storagePath);

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Updating director JSON with audio URL...",
      progressPct: 80,
    });

    const updatedSegments = directorJson.segments.map((s) =>
      s.segmentId === payload.segmentId ? { ...s, audioUrl } : s,
    );
    const updatedDirectorJson: DirectorJson = {
      ...directorJson,
      segments: updatedSegments,
    };

    const now = new Date();
    await ref.update({
      directorJson: updatedDirectorJson,
      updatedAt: now,
      auditLog: FieldValue.arrayUnion({
        at: now,
        by: "system",
        action: "generate-tts",
        details: { jobId: payload.jobId, segmentId: payload.segmentId, audioUrl },
      }),
    });

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.SUCCEEDED, {
      progressPct: 100,
      logMessage: `TTS audio generated and uploaded: ${audioUrl}`,
    });

    res.status(200).json({ ok: true, audioUrl, segmentId: payload.segmentId });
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
