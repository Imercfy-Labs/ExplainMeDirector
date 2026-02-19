import * as ffmpeg from "fluent-ffmpeg";
import * as fs from "fs";
import * as path from "path";
import * as tmp from "tmp";
import { Storage } from "@google-cloud/storage";
import type { DirectorJson } from "@explainme/shared";

const CANVAS_WIDTH = 1080;
const CANVAS_HEIGHT = 1920; // 9:16 aspect ratio
const FPS = 30;

interface RenderResult {
  mp4Path: string;
  vttPath: string;
  thumbPath: string;
  durationMs: number;
  resolution: string;
  fps: number;
  videoCodec: string;
  audioCodec: string;
}

export async function renderVideo(
  packageId: string,
  version: number,
  directorJson: DirectorJson,
): Promise<RenderResult> {
  const storage = new Storage();
  const bucketName = process.env.FIREBASE_STORAGE_BUCKET || process.env.FIREBASE_PROJECT_ID || "explainmedirector";
  const bucket = storage.bucket(bucketName);

  // Create temporary directory for working files
  const tmpDir = tmp.dirSync({ unsafeCleanup: true });
  const workDir = tmpDir.name;

  try {
    // Download all segment images and audio files
    const segmentFiles: Array<{ imagePath: string; audioPath: string; duration: number; subtitleText?: string }> = [];

    for (const segment of directorJson.segments) {
      if (!segment.imageUrl || !segment.audioUrl) {
        throw new Error(`Segment ${segment.segmentId} missing imageUrl or audioUrl`);
      }

      const imagePath = path.join(workDir, `${segment.segmentId}.png`);
      const audioPath = path.join(workDir, `${segment.segmentId}.mp3`);

      // Download image from Firebase Storage
      const imageUrl = segment.imageUrl;
      const imageBuffer = await downloadFromStorageOrUrl(storage, imageUrl, imagePath);
      fs.writeFileSync(imagePath, imageBuffer);

      // Download audio from Firebase Storage
      const audioUrl = segment.audioUrl;
      const audioBuffer = await downloadFromStorageOrUrl(storage, audioUrl, audioPath);
      fs.writeFileSync(audioPath, audioBuffer);

      segmentFiles.push({
        imagePath,
        audioPath,
        duration: segment.durationSec,
        subtitleText: segment.subtitleText,
      });
    }

    // Generate VTT captions file
    const vttPath = path.join(workDir, "captions.vtt");
    generateVttFile(segmentFiles, vttPath);

    // Composite video segments
    const outputMp4Path = path.join(workDir, "preview.mp4");
    await compositeVideo(segmentFiles, outputMp4Path);

    // Generate thumbnail from mid-frame
    const thumbPath = path.join(workDir, "thumb.jpg");
    await generateThumbnail(outputMp4Path, thumbPath);

    // Calculate total duration
    const totalDurationMs = segmentFiles.reduce((sum, seg) => sum + seg.duration * 1000, 0);

    // Upload to Firebase Storage
    const previewMp4Path = `explainme/${packageId}/v${version}/preview/preview.mp4`;
    const previewVttPath = `explainme/${packageId}/v${version}/preview/captions.vtt`;
    const previewThumbPath = `explainme/${packageId}/v${version}/preview/thumb.jpg`;

    await bucket.upload(outputMp4Path, { destination: previewMp4Path });
    await bucket.upload(vttPath, { destination: previewVttPath });
    await bucket.upload(thumbPath, { destination: previewThumbPath });

    // Make files public
    await bucket.file(previewMp4Path).makePublic();
    await bucket.file(previewVttPath).makePublic();
    await bucket.file(previewThumbPath).makePublic();

    return {
      mp4Path: `gs://${bucketName}/${previewMp4Path}`,
      vttPath: `gs://${bucketName}/${previewVttPath}`,
      thumbPath: `gs://${bucketName}/${previewThumbPath}`,
      durationMs: totalDurationMs,
      resolution: `${CANVAS_WIDTH}x${CANVAS_HEIGHT}`,
      fps: FPS,
      videoCodec: "h264",
      audioCodec: "aac",
    };
  } finally {
    tmpDir.removeCallback();
  }
}

async function downloadFromStorageOrUrl(storage: Storage, url: string, localPath: string): Promise<Buffer> {
  // Check if it's a gs:// URL
  if (url.startsWith("gs://")) {
    const match = url.match(/^gs:\/\/([^\/]+)\/(.+)$/);
    if (!match) throw new Error(`Invalid gs:// URL: ${url}`);
    const [, bucketName, filePath] = match;
    const file = storage.bucket(bucketName).file(filePath);
    const [buffer] = await file.download();
    return buffer;
  }

  // Check if it's a storage.googleapis.com URL
  if (url.includes("storage.googleapis.com")) {
    const match = url.match(/https:\/\/storage\.googleapis\.com\/([^\/]+)\/(.+)$/);
    if (!match) throw new Error(`Invalid storage URL: ${url}`);
    const [, bucketName, filePath] = match;
    const file = storage.bucket(bucketName).file(filePath);
    const [buffer] = await file.download();
    return buffer;
  }

  // Otherwise, fetch via HTTP
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to download ${url}: ${response.status} ${response.statusText}`);
  }
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}

function generateVttFile(
  segments: Array<{ duration: number; subtitleText?: string }>,
  outputPath: string,
): void {
  let vttContent = "WEBVTT\n\n";
  let currentTime = 0;

  for (const segment of segments) {
    const startTime = formatVttTime(currentTime);
    currentTime += segment.duration;
    const endTime = formatVttTime(currentTime);

    const text = segment.subtitleText || "";
    vttContent += `${startTime} --> ${endTime}\n${text}\n\n`;
  }

  fs.writeFileSync(outputPath, vttContent);
}

function formatVttTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const millis = Math.floor((seconds % 1) * 1000);
  return `${hours.toString().padStart(2, "0")}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${millis.toString().padStart(3, "0")}`;
}

async function compositeVideo(
  segments: Array<{ imagePath: string; audioPath: string; duration: number }>,
  outputPath: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    let command = ffmpeg();

    // Add all segments
    for (const segment of segments) {
      command = command
        .input(segment.imagePath)
        .inputOptions(["-loop", "1", "-t", segment.duration.toString()])
        .input(segment.audioPath);
    }

    // Complex filter to overlay images and audio
    // Inputs are added sequentially: image0(0), audio0(1), image1(2), audio1(3), ...
    // So video inputs are at even indices (0, 2, 4...) and audio at odd indices (1, 3, 5...)
    const filterComplex: string[] = [];

    // Scale and pad images to canvas size
    for (let i = 0; i < segments.length; i++) {
      const videoInputIndex = i * 2; // Even indices: 0, 2, 4...
      filterComplex.push(
        `[${videoInputIndex}]scale=${CANVAS_WIDTH}:${CANVAS_HEIGHT}:force_original_aspect_ratio=decrease,pad=${CANVAS_WIDTH}:${CANVAS_HEIGHT}:(ow-iw)/2:(oh-ih)/2:color=black[v${i}]`,
      );
    }

    // Concatenate video segments
    const concatInputs = segments.map((_, i) => `[v${i}]`).join("");
    filterComplex.push(`${concatInputs}concat=n=${segments.length}:v=1:a=0[outv]`);

    // Mix audio tracks - audio inputs are at odd indices (1, 3, 5...)
    const audioInputs = segments.map((_, i) => `[${i * 2 + 1}]`).join("");
    filterComplex.push(`${audioInputs}amix=inputs=${segments.length}:duration=longest[outa]`);

    command
      .complexFilter(filterComplex)
      .outputOptions(["-map", "[outv]", "-map", "[outa]"])
      .videoCodec("libx264")
      .audioCodec("aac")
      .outputFPS(FPS)
      .size(`${CANVAS_WIDTH}x${CANVAS_HEIGHT}`)
      .output(outputPath)
      .on("end", () => resolve())
      .on("error", (err) => reject(err))
      .run();
  });
}

async function generateThumbnail(videoPath: string, outputPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    ffmpeg(videoPath)
      .screenshots({
        timestamps: ["50%"], // Mid-frame
        filename: path.basename(outputPath),
        folder: path.dirname(outputPath),
        size: `${CANVAS_WIDTH}x${CANVAS_HEIGHT}`,
      })
      .on("end", () => resolve())
      .on("error", (err) => reject(err));
  });
}
