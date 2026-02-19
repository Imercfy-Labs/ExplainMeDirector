import { Request, Response } from "express";
import { getVersionDoc } from "../lib/firestore";
import { updateJobStatus, JOB_STATUS } from "../lib/jobs";
import { visualPath, uploadBuffer, getPublicUrl } from "../lib/storage";
import type { DirectorJson } from "@explainme/shared";
import { FieldValue } from "firebase-admin/firestore";
import * as admin from "firebase-admin";

interface GenerateImagePayload {
  packageId: string;
  version: number;
  jobId: string;
  segmentId: string;
  prompt?: string;
}

async function generateImageWithImagen(prompt: string): Promise<Buffer> {
  const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  const location = process.env.VERTEX_AI_LOCATION || "us-east4";
  const model = process.env.IMAGEN_MODEL || "imagen-3.0-generate-001";

  if (!projectId) {
    throw new Error("FIREBASE_PROJECT_ID or GCLOUD_PROJECT or GOOGLE_CLOUD_PROJECT must be set");
  }

  // Get access token for Vertex AI API
  const app = admin.app();
  const authClient = app.options.credential;
  if (!authClient) {
    throw new Error("Firebase Admin credentials not configured");
  }

  let accessToken: string;
  if (typeof authClient.getAccessToken === "function") {
    const tokenResponse = await authClient.getAccessToken();
    accessToken = tokenResponse.access_token;
  } else {
    // Fallback: try to get token from gcloud
    throw new Error("Unable to get access token. Ensure Application Default Credentials are configured.");
  }

  // Call Vertex AI Imagen API
  const apiUrl = `https://${location}-aiplatform.googleapis.com/v1/projects/${projectId}/locations/${location}/publishers/google/models/${model}:predict`;

  const requestBody = {
    instances: [
      {
        prompt: prompt,
      },
    ],
    parameters: {
      sampleCount: 1,
      aspectRatio: "9:16", // Vertical format for reels
      safetySetting: "block_medium_and_above", // Updated from deprecated "block_some"
      personGeneration: "allow_all",
    },
  };

  const response = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Imagen API error: ${response.status} ${response.statusText} - ${errorText}`);
  }

  const result = await response.json();
  
  // Extract base64 image from response
  if (!result.predictions || result.predictions.length === 0) {
    throw new Error("No predictions in Imagen API response");
  }

  const base64Image = result.predictions[0].bytesBase64Encoded;
  if (!base64Image) {
    throw new Error("No image data in Imagen API response");
  }

  return Buffer.from(base64Image, "base64");
}

export async function generateImageWorker(req: Request, res: Response): Promise<void> {
  try {
    const payload: GenerateImagePayload = req.body;

    if (!payload.packageId || !payload.version || !payload.jobId || !payload.segmentId) {
      res.status(400).json({ error: "Missing required fields" });
      return;
    }

    const { data, ref } = await getVersionDoc(payload.packageId, payload.version);
    const directorJson = (data.directorJson as DirectorJson) ?? null;

    if (!directorJson || !Array.isArray(directorJson.segments)) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: "No director JSON found",
      });
      res.status(400).json({ error: "No director JSON found" });
      return;
    }

    const segment = directorJson.segments.find((s) => s.segmentId === payload.segmentId);
    if (!segment) {
      await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.FAILED, {
        error: `Segment ${payload.segmentId} not found`,
      });
      res.status(404).json({ error: "Segment not found" });
      return;
    }

    const assetPrompt = payload.prompt ?? segment.visualPlan?.assetPrompt ?? "Educational illustration";

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: `Generating image with prompt: "${assetPrompt}"...`,
      progressPct: 10,
    });

    // Generate image using Imagen API
    const imageBuffer = await generateImageWithImagen(assetPrompt);

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Uploading image to Firebase Storage...",
      progressPct: 60,
    });

    // Upload to Firebase Storage
    const storagePath = visualPath(payload.packageId, payload.version, payload.segmentId);
    await uploadBuffer(storagePath, imageBuffer, "image/png");

    // Get public URL
    const imageUrl = await getPublicUrl(storagePath);

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.RUNNING, {
      logMessage: "Updating director JSON with image URL...",
      progressPct: 80,
    });

    // Update segment in directorJson with imageUrl
    const updatedSegments = directorJson.segments.map((s) =>
      s.segmentId === payload.segmentId ? { ...s, imageUrl } : s,
    );
    const updatedDirectorJson: DirectorJson = {
      ...directorJson,
      segments: updatedSegments,
    };

    // Save updated directorJson to Firestore
    const now = new Date();
    await ref.update({
      directorJson: updatedDirectorJson,
      updatedAt: now,
      auditLog: FieldValue.arrayUnion({
        at: now,
        by: "system",
        action: "generate-image",
        details: { jobId: payload.jobId, segmentId: payload.segmentId, imageUrl },
      }),
    });

    await updateJobStatus(payload.packageId, payload.version, payload.jobId, JOB_STATUS.SUCCEEDED, {
      progressPct: 100,
      logMessage: `Image generated and uploaded: ${imageUrl}`,
    });

    res.status(200).json({ ok: true, imageUrl, segmentId: payload.segmentId, prompt: assetPrompt });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (req.body?.jobId && req.body?.packageId && req.body?.version) {
      await updateJobStatus(req.body.packageId, req.body.version, req.body.jobId, JOB_STATUS.FAILED, {
        error: message,
      });
    }
    res.status(500).json({ error: message });
  }
}
