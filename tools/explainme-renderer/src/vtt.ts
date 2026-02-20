import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import type { DirectorSegment } from "@explainme/shared";
import { formatDuration } from "./utils.js";

export function generateVttCaptions(
  segments: DirectorSegment[],
  outputPath: string
): void {
  const dir = dirname(outputPath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  let cumulativeTime = 0;
  const vttLines: string[] = ["WEBVTT", ""];

  for (const segment of segments) {
    const startTime = cumulativeTime;
    const endTime = cumulativeTime + (segment.durationSec || 5.0);
    
    const subtitleText = segment.subtitleText || segment.narrationText || "";
    
    // Format: HH:MM:SS.mmm --> HH:MM:SS.mmm
    const startFormatted = formatDuration(startTime);
    const endFormatted = formatDuration(endTime);
    
    vttLines.push(`${startFormatted} --> ${endFormatted}`);
    vttLines.push(subtitleText);
    vttLines.push("");

    cumulativeTime = endTime;
  }

  writeFileSync(outputPath, vttLines.join("\n"), "utf-8");
  console.log(`✓ Generated VTT captions: ${outputPath}`);
}
