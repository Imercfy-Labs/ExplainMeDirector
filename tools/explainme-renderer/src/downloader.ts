import { createWriteStream, existsSync, mkdirSync } from "fs";
import { join, dirname } from "path";
import { Storage } from "@google-cloud/storage";
import { GoogleAuth } from "google-auth-library";

const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 1000;

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function convertGsUrlToHttp(gsUrl: string): string {
  const match = gsUrl.match(/^gs:\/\/([^\/]+)\/(.+)$/);
  if (!match) return gsUrl;
  const [, bucketName, path] = match;
  return `https://storage.googleapis.com/${bucketName}/${path}`;
}

async function downloadWithRetry(
  url: string,
  outputPath: string,
  retries: number = MAX_RETRIES
): Promise<void> {
  const dir = dirname(outputPath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      // Handle Firebase Storage URLs
      let httpUrl = url;
      if (url.startsWith("gs://")) {
        httpUrl = convertGsUrlToHttp(url);
      } else if (url.includes("storage.googleapis.com") || url.includes("firebasestorage.googleapis.com")) {
        httpUrl = url;
      }

      // Download from HTTP/HTTPS URL
      const response = await fetch(httpUrl);
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const buffer = await response.arrayBuffer();
      const writeStream = createWriteStream(outputPath);
      writeStream.write(Buffer.from(buffer));
      writeStream.end();

      await new Promise<void>((resolve, reject) => {
        writeStream.on("finish", resolve);
        writeStream.on("error", reject);
      });

      return;
    } catch (error) {
      if (attempt === retries) {
        throw new Error(
          `Failed to download ${url} after ${retries} attempts: ${error instanceof Error ? error.message : String(error)}`
        );
      }
      const delay = RETRY_DELAY_MS * Math.pow(2, attempt - 1);
      console.warn(`Download attempt ${attempt} failed, retrying in ${delay}ms...`);
      await sleep(delay);
    }
  }
}

export async function downloadImage(
  imageUrl: string | undefined,
  segmentId: string,
  tmpDir: string
): Promise<string> {
  if (!imageUrl) {
    throw new Error(`No imageUrl provided for segment ${segmentId}`);
  }

  const outputPath = join(tmpDir, "assets", `${segmentId}.png`);
  await downloadWithRetry(imageUrl, outputPath);
  console.log(`✓ Downloaded image: ${segmentId}.png`);
  return outputPath;
}

export async function downloadAudio(
  audioUrl: string | undefined,
  segmentId: string,
  tmpDir: string
): Promise<string | null> {
  if (!audioUrl) {
    return null;
  }

  const outputPath = join(tmpDir, "audio", `${segmentId}.mp3`);
  await downloadWithRetry(audioUrl, outputPath);
  console.log(`✓ Downloaded audio: ${segmentId}.mp3`);
  return outputPath;
}
