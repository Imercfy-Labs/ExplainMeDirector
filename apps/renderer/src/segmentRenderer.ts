import { join, dirname, resolve } from "path";
import { existsSync, mkdirSync } from "fs";
import ffmpeg from "fluent-ffmpeg";
import type { DirectorSegment, ShotType } from "@explainme/shared";

type OverlayPosition = "TOP_LEFT" | "TOP_RIGHT" | "CENTER" | "CENTER_RIGHT" | "BOTTOM_LEFT" | "BOTTOM_RIGHT";

interface OverlayPositionCoords {
  x: number;
  y: number;
}

function getOverlayPosition(position: string): OverlayPositionCoords {
  const positions: Record<OverlayPosition, OverlayPositionCoords> = {
    TOP_LEFT: { x: 50, y: 50 },
    TOP_RIGHT: { x: 1030, y: 50 },
    CENTER: { x: 540, y: 960 },
    CENTER_RIGHT: { x: 1030, y: 960 },
    BOTTOM_LEFT: { x: 50, y: 1870 },
    BOTTOM_RIGHT: { x: 1030, y: 1870 },
  };
  return positions[position as OverlayPosition] || positions.CENTER;
}

function getKenBurnsZoom(shotType: ShotType): number {
  switch (shotType) {
    case "FULL_VISUAL":
      return 1.08;
    case "HALF_TUTOR_VISUAL":
      return 1.05;
    case "FULL_TUTOR":
      return 1.02;
    default:
      return 1.05;
  }
}

function buildOverlayFilters(segment: DirectorSegment): string[] {
  const filters: string[] = [];
  
  // Check both segment.overlays and segment.visualPlan?.overlays
  const overlays = segment.overlays || (segment.visualPlan as { overlays?: typeof segment.overlays } | undefined)?.overlays || [];
  
  // Only apply overlays for FULL_VISUAL and HALF_TUTOR_VISUAL
  if (segment.shot.type !== "FULL_VISUAL" && segment.shot.type !== "HALF_TUTOR_VISUAL") {
    return filters;
  }

  overlays.forEach((overlay, index) => {
    if (overlay.type === "TEXT" && (overlay as { text?: string; position?: string }).text) {
      const textOverlay = overlay as unknown as { text: string; position?: string };
      const position = getOverlayPosition((textOverlay.position as string) || "CENTER");
      const text = textOverlay.text;
      
      // Drawtext filter: white text with blue stroke, bold font
      // Format: drawtext=text='text':x=X:y=Y:fontsize=48:fontcolor=white:borderw=3:bordercolor=0x0066FF:font=Arial
      const drawtextFilter = `drawtext=text='${text.replace(/'/g, "\\'")}':x=${position.x}:y=${position.y}:fontsize=48:fontcolor=white:borderw=3:bordercolor=0x0066FF:font=Arial`;
      filters.push(drawtextFilter);
    }
  });

  return filters;
}

export async function renderSegment(
  segment: DirectorSegment,
  imagePath: string,
  audioPath: string,
  assSubtitlePath: string,
  outputPath: string,
  tmpDir: string
): Promise<void> {
  const duration = segment.durationSec || 5.0;
  const zoomMax = getKenBurnsZoom(segment.shot.type);
  const fadeDuration = 0.3;

  // Ensure output directory exists
  const outputDir = dirname(outputPath);
  if (!existsSync(outputDir)) {
    mkdirSync(outputDir, { recursive: true });
  }

  // Use relative paths from process.cwd() for better Windows compatibility with fluent-ffmpeg
  // Absolute paths can cause issues with fluent-ffmpeg on Windows
  const getRelativePath = (absPath: string): string => {
    const cwd = process.cwd();
    if (absPath.startsWith(cwd)) {
      return absPath.slice(cwd.length + 1);
    }
    return absPath;
  };

  const relImagePath = getRelativePath(resolve(imagePath));
  const relAudioPath = getRelativePath(resolve(audioPath));
  const relAssPath = getRelativePath(resolve(assSubtitlePath));
  const relOutputPath = getRelativePath(resolve(outputPath));

  // Normalize paths for FFmpeg filters (use forward slashes)
  // FFmpeg on Windows can handle forward slashes in filter paths
  const normalizeFilterPath = (path: string): string => path.replace(/\\/g, "/");
  const normalizedAssPath = normalizeFilterPath(relAssPath);

  // FFmpeg timeout per segment (5 minutes)
  const SEGMENT_RENDER_TIMEOUT_MS = 300000; // 5 minutes per segment

  let ffmpegCommand: ffmpeg.FfmpegCommand | null = null;
  let timeoutId: NodeJS.Timeout | null = null;
  let isResolved = false;

  const renderPromise = new Promise<void>((resolve, reject) => {
    // Build filter chain
    // Note: Filters are applied sequentially, so order matters
    const filters: string[] = [
      // Scale and crop to 1080x1920
      "scale=1080:1920:force_original_aspect_ratio=increase",
      "crop=1080:1920",
      // Ken Burns zoom effect
      `zoompan=z='min(zoom+0.0005,${zoomMax})':d=${Math.floor(duration * 30)}:s=1080x1920`,
      // Fade in
      `fade=t=in:st=0:d=${fadeDuration}`,
      // Fade out
      `fade=t=out:st=${duration - fadeDuration}:d=${fadeDuration}`,
      // Burn ASS subtitles
      `ass=${normalizedAssPath}`,
    ];

    // Add overlay filters (drawtext) - these are applied after ASS subtitles
    const overlayFilters = buildOverlayFilters(segment);
    filters.push(...overlayFilters);

    const filterComplex = filters.join(",");

    ffmpegCommand = ffmpeg()
      .input(relImagePath)
      .inputOptions(["-loop", "1"])
      .input(relAudioPath)
      .videoFilters(filterComplex)
      .outputOptions([
        "-y", // Overwrite output file
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-t", duration.toString(),
        "-shortest",
        "-c:a", "aac",
        "-b:a", "192k",
        "-r", "30",
      ])
      .output(relOutputPath)
      .on("start", (commandLine: string) => {
        console.log(`[Renderer] Rendering segment ${segment.segmentId}...`);
        console.log(`[Renderer] FFmpeg command: ${commandLine}`);
      })
      .on("progress", (progress: { percent?: number }) => {
        if (progress.percent) {
          process.stdout.write(`\r  Progress: ${Math.round(progress.percent)}%`);
        }
      })
      .on("end", () => {
        if (!isResolved) {
          isResolved = true;
          if (timeoutId) clearTimeout(timeoutId);
          console.log(`\n[Renderer] ✓ Rendered segment: ${segment.segmentId}`);
          resolve();
        }
      })
      .on("error", (err: Error) => {
        if (!isResolved) {
          isResolved = true;
          if (timeoutId) clearTimeout(timeoutId);
          reject(new Error(`FFmpeg error for segment ${segment.segmentId}: ${err.message}`));
        }
      });

    ffmpegCommand.run();
  });

  // Add timeout wrapper that kills FFmpeg process
  const timeoutPromise = new Promise<void>((_, reject) => {
    timeoutId = setTimeout(() => {
      if (!isResolved) {
        isResolved = true;
        console.error(`[Renderer] Segment ${segment.segmentId} timeout after ${SEGMENT_RENDER_TIMEOUT_MS}ms - killing FFmpeg process...`);
        
        // Kill the FFmpeg process
        if (ffmpegCommand) {
          try {
            ffmpegCommand.kill('SIGKILL');
            console.log(`[Renderer] FFmpeg process killed for segment ${segment.segmentId}`);
          } catch (killError) {
            console.error(`[Renderer] Failed to kill FFmpeg process:`, killError);
          }
        }
        
        reject(new Error(`Segment ${segment.segmentId} render timeout after ${SEGMENT_RENDER_TIMEOUT_MS}ms (${SEGMENT_RENDER_TIMEOUT_MS / 60000} minutes)`));
      }
    }, SEGMENT_RENDER_TIMEOUT_MS);
  });

  // Race between render and timeout
  try {
    await Promise.race([renderPromise, timeoutPromise]);
  } catch (error) {
    // Ensure cleanup on error
    if (timeoutId) clearTimeout(timeoutId);
    throw error;
  }
}

export function getSegmentOutputPath(segment: DirectorSegment, index: number, tmpDir: string): string {
  return join(tmpDir, "segments", `${String(index + 1).padStart(2, "0")}_${segment.segmentId}.mp4`);
}
