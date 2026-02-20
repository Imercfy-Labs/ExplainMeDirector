import { writeFileSync, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { execSync } from "child_process";
import { GoogleAuth } from "google-auth-library";
import type { DirectorSegment, TtsOptions } from "@explainme/shared";

const GEMINI_TTS_DEFAULTS: Required<Omit<TtsOptions, "stylePrompt">> & { stylePrompt?: string } = {
  model: "gemini-2.5-flash-tts",
  voice: "Kore",
  languageCode: "en-US",
  speakingRate: 1.0,
  pitch: 0,
};

function resolveTtsOptions(segment: DirectorSegment): {
  model: string;
  voice: string;
  languageCode: string;
  stylePrompt: string | undefined;
  speakingRate: number;
  pitch: number;
} {
  const fromSegment = segment.ttsOptions;
  return {
    model: fromSegment?.model || GEMINI_TTS_DEFAULTS.model,
    voice: fromSegment?.voice || GEMINI_TTS_DEFAULTS.voice,
    languageCode: fromSegment?.languageCode || GEMINI_TTS_DEFAULTS.languageCode,
    stylePrompt: fromSegment?.stylePrompt,
    speakingRate: fromSegment?.speakingRate ?? GEMINI_TTS_DEFAULTS.speakingRate,
    pitch: fromSegment?.pitch ?? GEMINI_TTS_DEFAULTS.pitch,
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

async function generateSilentAudio(
  segment: DirectorSegment,
  outputPath: string
): Promise<void> {
  const duration = segment.durationSec || 5.0;
  const dir = dirname(outputPath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  try {
    // Use FFmpeg's anullsrc filter to generate silent audio
    // anullsrc generates silent audio, -t sets duration, -ac 2 sets stereo, -ar 44100 sets sample rate
    execSync(
      `ffmpeg -f lavfi -i anullsrc=channel_layout=stereo:sample_rate=44100 -t ${duration} -acodec libmp3lame -b:a 192k "${outputPath}"`,
      { stdio: "pipe" }
    );
    console.log(`✓ Generated silent audio: ${segment.segmentId}.mp3 (${duration}s)`);
  } catch (error) {
    throw new Error(
      `Failed to generate silent audio for segment ${segment.segmentId}: ${error instanceof Error ? error.message : String(error)}`
    );
  }
}

export async function generateTtsIfNeeded(
  segment: DirectorSegment,
  tmpDir: string
): Promise<string> {
  const outputPath = join(tmpDir, "audio", `${segment.segmentId}.mp3`);

  // Cache: skip if file exists
  if (existsSync(outputPath)) {
    console.log(`✓ Using cached TTS: ${segment.segmentId}.mp3`);
    return outputPath;
  }

  // Skip if audioUrl exists
  if (segment.audioUrl) {
    throw new Error(`Segment ${segment.segmentId} already has audioUrl, use downloadAudio instead`);
  }

  const narrationText = segment.narrationText || "";
  if (!narrationText.trim()) {
    throw new Error(`Segment ${segment.segmentId} has no narrationText for TTS generation`);
  }

  console.log(`Generating TTS for segment ${segment.segmentId}...`);
  const ttsOptions = resolveTtsOptions(segment);

  try {
    const audioBuffer = await synthesizeGeminiTts(narrationText, ttsOptions);

    const dir = dirname(outputPath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    writeFileSync(outputPath, audioBuffer);

    console.log(`✓ Generated TTS: ${segment.segmentId}.mp3`);
    return outputPath;
  } catch (error) {
    // Check if error is related to authentication/credentials
    const errorMessage = error instanceof Error ? error.message : String(error);
    const isAuthError =
      errorMessage.includes("Failed to get access token") ||
      errorMessage.includes("authentication") ||
      errorMessage.includes("credentials") ||
      errorMessage.includes("GOOGLE_APPLICATION_CREDENTIALS") ||
      errorMessage.includes("401") ||
      errorMessage.includes("403");

    if (isAuthError) {
      console.warn(
        `⚠ TTS generation failed (missing Google Cloud credentials). Using silent audio fallback for segment ${segment.segmentId}...`
      );
      console.warn(
        `  To enable TTS, set GOOGLE_APPLICATION_CREDENTIALS environment variable pointing to your service account JSON file.`
      );
      await generateSilentAudio(segment, outputPath);
      return outputPath;
    }

    // Re-throw non-auth errors
    throw error;
  }
}
