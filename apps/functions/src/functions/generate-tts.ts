import { HttpsError, CallableRequest } from "firebase-functions/v2/https";
import { verifyCallableAuth } from "../lib/auth";
import { getVersionDoc } from "../lib/firestore";
import { createJob, generateJobId, JOB_STATUS } from "../lib/jobs";
import { createCloudTask, getWorkerUrl } from "../lib/cloud-tasks";

interface GenerateTtsRequest {
  packageId: string;
  version: number;
  segmentId: string;
  voice?: string;
  languageCode?: string;
  stylePrompt?: string;
  speakingRate?: number;
  pitch?: number;
  model?: string;
}

export async function generateTts(
  request: CallableRequest<GenerateTtsRequest>,
): Promise<{ ok: boolean; jobId: string }> {
  try {
    await verifyCallableAuth(request);
    const {
      packageId,
      version,
      segmentId,
      voice,
      languageCode,
      stylePrompt,
      speakingRate,
      pitch,
      model,
    } = request.data;

  if (!packageId || !version || !segmentId) {
    throw new HttpsError("invalid-argument", "Missing required fields: packageId, version, segmentId");
  }

  // Verify version exists
  await getVersionDoc(packageId, version);

  // Create job
  const jobId = generateJobId("tts");
  await createJob(packageId, version, jobId, "TTS_GENERATE", JOB_STATUS.QUEUED);

  // Create Cloud Task
  const queueName = process.env.CLOUD_TASKS_QUEUE_GENERATE_TTS || "generate-tts-queue";
  const workerUrl = getWorkerUrl("generateTtsWorkerHandler");
  
    await createCloudTask(
      queueName,
      {
        packageId,
        version,
        jobId,
        segmentId,
        voice: voice ?? undefined,
        languageCode: languageCode ?? undefined,
        stylePrompt: stylePrompt ?? undefined,
        speakingRate: speakingRate ?? undefined,
        pitch: pitch ?? undefined,
        model: model ?? undefined,
      },
      workerUrl
    );

    return { ok: true, jobId };
  } catch (error) {
    if (error instanceof HttpsError) {
      throw error;
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error("[generateTts] error:", message, error);
    if (/not found|Version .* not found/i.test(message)) {
      throw new HttpsError(
        "failed-precondition",
        "Version not found in Firestore. Save your draft from the Director page first so the version exists.",
      );
    }
    console.error("[generateTts] internal error:", error);
    throw new HttpsError("internal", `TTS failed: ${message}`);
  }
}
