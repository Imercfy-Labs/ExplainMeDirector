import { writeFileSync, mkdirSync, existsSync } from "fs";
import { join, dirname } from "path";
import ffmpeg from "fluent-ffmpeg";

export async function concatenateSegments(
  segmentPaths: string[],
  outputPath: string
): Promise<void> {
  if (segmentPaths.length === 0) {
    throw new Error("No segments to concatenate");
  }

  const dir = dirname(outputPath);
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }

  // Create concat list file
  const concatListPath = join(dir, "concat_list.txt");
  const concatListContent = segmentPaths
    .map((path) => `file '${path.replace(/\\/g, "/")}'`)
    .join("\n");
  writeFileSync(concatListPath, concatListContent, "utf-8");

  console.log(`Concatenating ${segmentPaths.length} segments...`);

  return new Promise((resolve, reject) => {
    ffmpeg()
      .input(concatListPath)
      .inputOptions(["-f", "concat", "-safe", "0"])
      .outputOptions(["-c", "copy"])
      .output(outputPath)
      .on("start", () => {
        console.log("Starting concatenation...");
      })
      .on("progress", (progress: { percent?: number }) => {
        if (progress.percent) {
          process.stdout.write(`\r  Progress: ${Math.round(progress.percent)}%`);
        }
      })
      .on("end", () => {
        console.log(`\n✓ Concatenated video: ${outputPath}`);
        resolve();
      })
      .on("error", (err: Error) => {
        reject(new Error(`FFmpeg concat error: ${err.message}`));
      })
      .run();
  });
}
