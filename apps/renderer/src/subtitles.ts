import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import type { DirectorSegment } from "@explainme/shared";

function wordWrap(text: string, maxCharsPerLine: number = 40): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let currentLine = "";

  for (const word of words) {
    if (currentLine.length + word.length + 1 <= maxCharsPerLine) {
      currentLine = currentLine ? `${currentLine} ${word}` : word;
    } else {
      if (currentLine) {
        lines.push(currentLine);
      }
      currentLine = word;
    }
  }
  if (currentLine) {
    lines.push(currentLine);
  }

  return lines.slice(0, 2); // Max 2 lines
}

export function generateAssSubtitle(segment: DirectorSegment, outputPath: string): void {
  const dir = dirname(outputPath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  const subtitleText = segment.subtitleText || segment.narrationText || "";
  const duration = segment.durationSec || 5.0;
  
  // Word wrap to max 2 lines
  const lines = wordWrap(subtitleText, 40);
  const formattedText = lines.join("\\N");

  // ASS format
  // Style: Name, Font, FontSize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
  // Yellow text (#FACC15), black outline (4px), shadow (2px), Arial, size 80, bottom center (marginV: 150px)
  const assContent = `[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Arial,80,&H00FACC15,&H00000000,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,4,2,2,50,50,150,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
Dialogue: 0,0:00:00.00,${formatAssTime(duration)},Default,,0,0,0,,${escapeAssText(formattedText)}
`;

  writeFileSync(outputPath, assContent, "utf-8");
}

function formatAssTime(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  const centiseconds = Math.floor((seconds % 1) * 100);
  return `${hours}:${minutes.toString().padStart(2, "0")}:${secs.toString().padStart(2, "0")}.${centiseconds.toString().padStart(2, "0")}`;
}

function escapeAssText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\{/g, "\\{")
    .replace(/\}/g, "\\}");
}

export function getAssSubtitlePath(segmentId: string, tmpDir: string): string {
  return join(tmpDir, "subtitles", `${segmentId}.ass`);
}
