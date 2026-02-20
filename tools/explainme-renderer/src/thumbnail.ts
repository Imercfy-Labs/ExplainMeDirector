import { dirname, basename } from "path";
import ffmpeg from "fluent-ffmpeg";
import { execSync } from "child_process";

function getVideoDuration(videoPath: string): number {
  try {
    const output = execSync(
      `ffprobe -v error -show_entries format=duration -of default=noprint_wrappers=1:nokey=1 "${videoPath}"`,
      { encoding: "utf-8" }
    );
    return parseFloat(output.trim());
  } catch (error) {
    throw new Error(`Failed to get video duration: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export async function generateThumbnail(
  videoPath: string,
  outputPath: string
): Promise<void> {
  const duration = getVideoDuration(videoPath);
  const thumbnailTime = duration * 0.4; // 40% of duration

  console.log(`Extracting thumbnail at ${thumbnailTime.toFixed(2)}s (40% of ${duration.toFixed(2)}s)...`);

  return new Promise((resolve, reject) => {
    const outputDir = dirname(outputPath);
    const filename = basename(outputPath);

    ffmpeg(videoPath)
      .screenshots({
        timestamps: [thumbnailTime],
        filename: filename,
        folder: outputDir,
        size: "1080x1920",
      })
      .on("end", () => {
        console.log(`✓ Generated thumbnail: ${outputPath}`);
        resolve();
      })
      .on("error", (err) => {
        reject(new Error(`Thumbnail generation error: ${err.message}`));
      });
  });
}
