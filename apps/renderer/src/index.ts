import express from "express";
import { renderVideo } from "./renderer";

const app = express();
const port = process.env.PORT || 8080;

app.use(express.json({ limit: "10mb" }));

app.post("/render", async (req, res) => {
  try {
    const { packageId, version, directorJson } = req.body;

    if (!packageId || !version || !directorJson) {
      res.status(400).json({ error: "Missing required fields: packageId, version, directorJson" });
      return;
    }

    const result = await renderVideo(packageId, version, directorJson);

    res.status(200).json({
      ok: true,
      mp4Path: result.mp4Path,
      vttPath: result.vttPath,
      thumbPath: result.thumbPath,
      durationMs: result.durationMs,
      resolution: result.resolution,
      fps: result.fps,
      videoCodec: result.videoCodec,
      audioCodec: result.audioCodec,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("Render error:", message);
    res.status(500).json({ error: message });
  }
});

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/status", (req, res) => {
  res.status(200).json({ 
    status: "ok",
    uptime: process.uptime(),
    memory: process.memoryUsage(),
    timestamp: new Date().toISOString(),
  });
});

app.listen(port, () => {
  console.log(`Renderer service listening on port ${port}`);
});
