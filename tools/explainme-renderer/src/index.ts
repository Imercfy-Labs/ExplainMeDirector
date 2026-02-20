#!/usr/bin/env node

import { resolve, join } from "path";
import { existsSync, mkdirSync } from "fs";
import { checkFfmpegAvailability } from "./utils.js";
import { loadAndNormalizeManifest } from "./manifest.js";
import { downloadImage, downloadAudio } from "./downloader.js";
import { generateTtsIfNeeded } from "./tts.js";
import { generateAssSubtitle, getAssSubtitlePath } from "./subtitles.js";
import { renderSegment, getSegmentOutputPath } from "./ffmpegSegment.js";
import { concatenateSegments } from "./concat.js";
import { generateThumbnail } from "./thumbnail.js";
import { generateVttCaptions } from "./vtt.js";
import { uploadToFirebase } from "./firebase.js";
import type { DirectorSegment } from "@explainme/shared";

async function main() {
  const manifestPath = process.argv[2];
  if (!manifestPath) {
    console.error("Usage: npm run render -- <manifest.json>");
    process.exit(1);
  }

  const resolvedManifestPath = resolve(manifestPath);
  if (!existsSync(resolvedManifestPath)) {
    console.error(`Manifest file not found: ${resolvedManifestPath}`);
    process.exit(1);
  }

  // Setup directories
  const tmpDir = resolve(process.cwd(), "tmp");
  const outDir = resolve(process.cwd(), "out");
  
  [join(tmpDir, "assets"), join(tmpDir, "audio"), join(tmpDir, "subtitles"), join(tmpDir, "segments")].forEach((dir) => {
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
  });
  
  if (!existsSync(outDir)) {
    mkdirSync(outDir, { recursive: true });
  }

  try {
    // 1. Check FFmpeg availability
    console.log("Checking FFmpeg availability...");
    checkFfmpegAvailability();

    // 2. Load and normalize manifest
    console.log("\nLoading manifest...");
    const { manifest, warnings } = loadAndNormalizeManifest(resolvedManifestPath);
    if (warnings.length > 0) {
      console.warn("\nWarnings:");
      warnings.forEach((w) => console.warn(`  - ${w}`));
    }
    console.log(`✓ Loaded manifest with ${manifest.segments.length} segments`);

    // Extract packageId and version from manifest if available (may be in metadata)
    const packageId = (manifest as { packageId?: string }).packageId || "unknown";
    const version = (manifest as { version?: number }).version || 1;

    // 3. Download assets
    console.log("\nDownloading assets...");
    const imagePaths: string[] = [];
    const audioPaths: (string | null)[] = [];

    for (const segment of manifest.segments) {
      try {
        const imagePath = await downloadImage(segment.imageUrl, segment.segmentId, tmpDir);
        imagePaths.push(imagePath);
      } catch (error) {
        const errorMsg = error instanceof Error ? error.message : String(error);
        console.error(`\n✗ Failed to download image for segment ${segment.segmentId}`);
        console.error(`  Error: ${errorMsg}`);
        console.error(`  Image URL: ${segment.imageUrl}`);
        console.error(`  Tip: Check your internet connection and verify the URL is accessible.`);
        throw error;
      }

      if (segment.audioUrl) {
        try {
          const audioPath = await downloadAudio(segment.audioUrl, segment.segmentId, tmpDir);
          audioPaths.push(audioPath);
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          console.error(`\n✗ Failed to download audio for segment ${segment.segmentId}`);
          console.error(`  Error: ${errorMsg}`);
          console.error(`  Audio URL: ${segment.audioUrl}`);
          console.error(`  Tip: Check your internet connection and verify the URL is accessible.`);
          throw error;
        }
      } else {
        audioPaths.push(null);
      }
    }

    // 4. Generate missing TTS
    console.log("\nGenerating TTS for segments without audio...");
    for (let i = 0; i < manifest.segments.length; i++) {
      const segment = manifest.segments[i];
      if (!audioPaths[i]) {
        try {
          const audioPath = await generateTtsIfNeeded(segment, tmpDir);
          audioPaths[i] = audioPath;
        } catch (error) {
          const errorMsg = error instanceof Error ? error.message : String(error);
          console.error(`\n✗ Failed to generate TTS for segment ${segment.segmentId}`);
          console.error(`  Error: ${errorMsg}`);
          console.error(`  Narration text: ${segment.narrationText || "(empty)"}`);
          console.error(`  Tip: If Google Cloud credentials are missing, silent audio fallback should be used automatically.`);
          console.error(`  To enable TTS: Set GOOGLE_APPLICATION_CREDENTIALS environment variable.`);
          throw error;
        }
      }
    }

    // 5. Generate ASS subtitles and render segments
    console.log("\nRendering segments...");
    const segmentOutputPaths: string[] = [];

    for (let i = 0; i < manifest.segments.length; i++) {
      const segment = manifest.segments[i];
      const imagePath = imagePaths[i];
      const audioPath = audioPaths[i];

      if (!audioPath) {
        throw new Error(`No audio available for segment ${segment.segmentId}`);
      }

      // Generate ASS subtitle
      const assPath = getAssSubtitlePath(segment.segmentId, tmpDir);
      generateAssSubtitle(segment, assPath);

      // Render segment
      const segmentOutputPath = getSegmentOutputPath(segment, i, tmpDir);
      await renderSegment(segment, imagePath, audioPath, assPath, segmentOutputPath, tmpDir);
      segmentOutputPaths.push(segmentOutputPath);
    }

    // 6. Concatenate segments
    console.log("\nConcatenating segments...");
    const finalMp4Path = join(outDir, "final.mp4");
    await concatenateSegments(segmentOutputPaths, finalMp4Path);

    // 7. Generate thumbnail
    console.log("\nGenerating thumbnail...");
    const thumbnailPath = join(outDir, "thumb.jpg");
    await generateThumbnail(finalMp4Path, thumbnailPath);

    // 8. Generate VTT captions
    console.log("\nGenerating VTT captions...");
    const captionsVttPath = join(outDir, "captions.vtt");
    generateVttCaptions(manifest.segments, captionsVttPath);

    // 9. Optional Firebase upload
    if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON && process.env.FIREBASE_STORAGE_BUCKET) {
      console.log("\nUploading to Firebase...");
      try {
        const urls = await uploadToFirebase(packageId, version, finalMp4Path, captionsVttPath, thumbnailPath);
        console.log("\n✓ Upload complete:");
        console.log(`  Preview MP4: ${urls.previewMp4Url}`);
        console.log(`  Captions VTT: ${urls.captionsVttUrl}`);
        console.log(`  Thumbnail: ${urls.thumbnailUrl}`);
      } catch (error) {
        console.warn(`Firebase upload failed: ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    // 10. Print summary
    console.log("\n" + "=".repeat(60));
    console.log("✓ Rendering complete!");
    console.log("=".repeat(60));
    console.log(`\nOutput files:`);
    console.log(`  Video: ${finalMp4Path}`);
    console.log(`  Thumbnail: ${thumbnailPath}`);
    console.log(`  Captions: ${captionsVttPath}`);
    console.log(`\nTemporary files: ${tmpDir}`);
    console.log(`Output directory: ${outDir}`);
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.error("\n" + "=".repeat(60));
    console.error("✗ Rendering failed");
    console.error("=".repeat(60));
    console.error(`\nError: ${errorMsg}`);
    
    // Provide helpful suggestions based on error type
    if (errorMsg.includes("FFmpeg") || errorMsg.includes("FFprobe")) {
      console.error("\nFFmpeg Installation Help:");
      console.error("  Windows: winget install ffmpeg");
      console.error("  macOS: brew install ffmpeg");
      console.error("  Linux: apt-get install ffmpeg or yum install ffmpeg");
      console.error("  After installation, restart your terminal or refresh PATH.");
    } else if (errorMsg.includes("download") || errorMsg.includes("fetch")) {
      console.error("\nDownload Error Help:");
      console.error("  - Check your internet connection");
      console.error("  - Verify the URLs in your manifest are accessible");
      console.error("  - Check if any firewall/proxy settings are blocking requests");
    } else if (errorMsg.includes("TTS") || errorMsg.includes("Google Cloud")) {
      console.error("\nTTS Error Help:");
      console.error("  - Silent audio fallback should be used automatically if credentials are missing");
      console.error("  - To enable TTS: Set GOOGLE_APPLICATION_CREDENTIALS environment variable");
      console.error("  - Verify your Google Cloud project has Text-to-Speech API enabled");
    }
    
    console.error(`\nTemporary files: ${tmpDir}`);
    console.error(`Output directory: ${outDir}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
