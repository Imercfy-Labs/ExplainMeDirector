import ffmpeg from "fluent-ffmpeg";
import * as fs from "fs";
import * as path from "path";
import * as tmp from "tmp";
import { Storage } from "@google-cloud/storage";
import type { DirectorJson, DirectorSegment } from "@explainme/shared";
import { downloadImage, downloadAudio } from "./downloader";
import { generateTtsIfNeeded } from "./tts";
import { generateAssSubtitle, getAssSubtitlePath } from "./subtitles";
import { renderSegment, getSegmentOutputPath } from "./segmentRenderer";
import { concatenateSegments } from "./concat";
import { generateVttCaptions } from "./vtt";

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

  // Overall render timeout tracking
  const RENDER_START_TIME = Date.now();
  const MAX_RENDER_TIME_MS = 600000; // 10 minutes total

  // Check timeout helper function
  const checkTimeout = () => {
    const elapsed = Date.now() - RENDER_START_TIME;
    if (elapsed > MAX_RENDER_TIME_MS) {
      throw new Error(`Render timeout: Exceeded ${MAX_RENDER_TIME_MS}ms (${MAX_RENDER_TIME_MS / 60000} minutes). Elapsed: ${elapsed}ms (${Math.round(elapsed / 60000)} minutes)`);
    }
  };

  try {
    console.log(`[Renderer] Starting video rendering for package ${packageId}, version ${version}`);
    console.log(`[Renderer] Processing ${directorJson.segments.length} segments...`);
    console.log(`[Renderer] Overall timeout: ${MAX_RENDER_TIME_MS}ms (${MAX_RENDER_TIME_MS / 60000} minutes)`);

    // Step 1: Download all segment images and audio files
    const segmentAssets: Array<{
      segment: DirectorSegment;
      imagePath: string;
      audioPath: string;
      assPath: string;
      segmentOutputPath: string;
    }> = [];

    for (let i = 0; i < directorJson.segments.length; i++) {
      checkTimeout(); // Check timeout before processing each segment
      
      const segment = directorJson.segments[i];
      const segmentPrepStartTime = Date.now();
      console.log(`\n[Renderer] Processing segment ${i + 1}/${directorJson.segments.length}: ${segment.segmentId}`);

      try {
        // Download image
        if (!segment.imageUrl) {
          throw new Error(`Segment ${segment.segmentId} missing imageUrl`);
        }
        const imageDownloadStart = Date.now();
        const imagePath = await downloadImage(segment.imageUrl, segment.segmentId, workDir);
        console.log(`[Renderer] Downloaded image for segment ${segment.segmentId} in ${Date.now() - imageDownloadStart}ms`);

        // Download or generate audio
        let audioPath: string;
        const audioStart = Date.now();
        if (segment.audioUrl) {
          const downloadedAudio = await downloadAudio(segment.audioUrl, segment.segmentId, workDir);
          if (!downloadedAudio) {
            throw new Error(`Failed to download audio for segment ${segment.segmentId}`);
          }
          audioPath = downloadedAudio;
          console.log(`[Renderer] Downloaded audio for segment ${segment.segmentId} in ${Date.now() - audioStart}ms`);
        } else {
          // Generate TTS for missing audio
          audioPath = await generateTtsIfNeeded(segment, workDir);
          console.log(`[Renderer] Generated TTS for segment ${segment.segmentId} in ${Date.now() - audioStart}ms`);
        }

        // Generate ASS subtitle file
        const assPath = getAssSubtitlePath(segment.segmentId, workDir);
        generateAssSubtitle(segment, assPath);

        // Get segment output path
        const segmentOutputPath = getSegmentOutputPath(segment, i, workDir);

        segmentAssets.push({
          segment,
          imagePath,
          audioPath,
          assPath,
          segmentOutputPath,
        });

        const segmentPrepDuration = Date.now() - segmentPrepStartTime;
        console.log(`[Renderer] Prepared segment ${i + 1}/${directorJson.segments.length} in ${segmentPrepDuration}ms`);
      } catch (error) {
        const segmentPrepDuration = Date.now() - segmentPrepStartTime;
        console.error(`[Renderer] FAILED to prepare segment ${i + 1}/${directorJson.segments.length} after ${segmentPrepDuration}ms:`, error);
        throw new Error(`Failed to prepare segment ${segment.segmentId}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    // Step 2: Render each segment individually with Ken Burns + ASS + overlays
    console.log(`\n[Renderer] Rendering ${segmentAssets.length} segments...`);
    const segmentPaths: string[] = [];
    for (let i = 0; i < segmentAssets.length; i++) {
      checkTimeout(); // Check timeout before rendering each segment
      
      const asset = segmentAssets[i];
      const segmentStartTime = Date.now();
      
      try {
        console.log(`[Renderer] Starting segment ${i + 1}/${segmentAssets.length}: ${asset.segment.segmentId}`);
        await renderSegment(
          asset.segment,
          asset.imagePath,
          asset.audioPath,
          asset.assPath,
          asset.segmentOutputPath,
          workDir
        );
        const segmentDuration = Date.now() - segmentStartTime;
        console.log(`[Renderer] Completed segment ${i + 1}/${segmentAssets.length} in ${segmentDuration}ms (${Math.round(segmentDuration / 1000)}s)`);
        segmentPaths.push(asset.segmentOutputPath);
      } catch (error) {
        const segmentDuration = Date.now() - segmentStartTime;
        console.error(`[Renderer] FAILED segment ${i + 1}/${segmentAssets.length} after ${segmentDuration}ms (${Math.round(segmentDuration / 1000)}s):`, error);
        throw new Error(`Segment ${asset.segment.segmentId} failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    // Step 3: Concatenate segment MP4s using concat demuxer
    checkTimeout(); // Check timeout before concatenation
    console.log(`[Renderer] Concatenating ${segmentPaths.length} segments...`);
    const concatStartTime = Date.now();
    const outputMp4Path = path.join(workDir, "final.mp4");
    await concatenateSegments(segmentPaths, outputMp4Path);
    console.log(`[Renderer] Concatenation completed in ${Date.now() - concatStartTime}ms`);

    // Step 4: Generate thumbnail at 40% duration
    checkTimeout(); // Check timeout before thumbnail generation
    console.log(`[Renderer] Generating thumbnail...`);
    const thumbStartTime = Date.now();
    const thumbPath = path.join(workDir, "thumb.jpg");
    await generateThumbnail(outputMp4Path, thumbPath);
    console.log(`[Renderer] Thumbnail generated in ${Date.now() - thumbStartTime}ms`);

    // Step 5: Generate VTT captions file
    console.log(`[Renderer] Generating VTT captions...`);
    const vttPath = path.join(workDir, "captions.vtt");
    generateVttCaptions(directorJson.segments, vttPath);

    // Step 6: Calculate total duration
    const totalDurationMs = directorJson.segments.reduce((sum, seg) => sum + (seg.durationSec || 5.0) * 1000, 0);

    // Step 7: Upload to Firebase Storage
    checkTimeout(); // Check timeout before upload
    console.log(`[Renderer] Uploading files to Firebase Storage...`);
    const uploadStartTime = Date.now();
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

    const totalRenderTime = Date.now() - RENDER_START_TIME;
    console.log(`[Renderer] ✓ Video rendering complete! Total time: ${totalRenderTime}ms (${Math.round(totalRenderTime / 1000)}s)`);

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
  } catch (error) {
    const totalRenderTime = Date.now() - RENDER_START_TIME;
    console.error(`[Renderer] Render failed after ${totalRenderTime}ms (${Math.round(totalRenderTime / 1000)}s):`, error);
    throw error;
  } finally {
    tmpDir.removeCallback();
  }
}

async function generateThumbnail(videoPath: string, outputPath: string): Promise<void> {
  const THUMBNAIL_TIMEOUT_MS = 60000; // 1 minute for thumbnail generation
  let thumbnailCommand: ffmpeg.FfmpegCommand | null = null;
  let timeoutId: NodeJS.Timeout | null = null;
  let isResolved = false;

  const thumbnailPromise = new Promise<void>((resolve, reject) => {
    thumbnailCommand = ffmpeg(videoPath)
      .screenshots({
        timestamps: ["40%"], // Extract at 40% duration (not 50%)
        filename: path.basename(outputPath),
        folder: path.dirname(outputPath),
        size: `${CANVAS_WIDTH}x${CANVAS_HEIGHT}`,
      })
      .on("end", () => {
        if (!isResolved) {
          isResolved = true;
          if (timeoutId) clearTimeout(timeoutId);
          resolve();
        }
      })
      .on("error", (err: Error) => {
        if (!isResolved) {
          isResolved = true;
          if (timeoutId) clearTimeout(timeoutId);
          reject(err);
        }
      });
  });

  const timeoutPromise = new Promise<void>((_, reject) => {
    timeoutId = setTimeout(() => {
      if (!isResolved) {
        isResolved = true;
        console.error(`[Renderer] Thumbnail generation timeout after ${THUMBNAIL_TIMEOUT_MS}ms - killing FFmpeg process...`);
        if (thumbnailCommand) {
          try {
            thumbnailCommand.kill('SIGKILL');
            console.log(`[Renderer] FFmpeg thumbnail process killed`);
          } catch (killError) {
            console.error(`[Renderer] Failed to kill FFmpeg thumbnail process:`, killError);
          }
        }
        reject(new Error(`Thumbnail generation timeout after ${THUMBNAIL_TIMEOUT_MS}ms`));
      }
    }, THUMBNAIL_TIMEOUT_MS);
  });

  try {
    await Promise.race([thumbnailPromise, timeoutPromise]);
  } catch (error) {
    if (timeoutId) clearTimeout(timeoutId);
    throw error;
  }
}
