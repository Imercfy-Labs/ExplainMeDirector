import { onCall, onRequest } from "firebase-functions/v2/https";
import { initializeFirebaseAdmin } from "./lib/auth";
import { initializeGemini } from "./lib/gemini";
import { initializeValidation } from "./lib/validation";
import { initializeStorage } from "./lib/storage";
import { regenerateSegment } from "./functions/regenerate-segment";
import { generateTts } from "./functions/generate-tts";
import { generateImage } from "./functions/generate-image";
import { generateDirector } from "./functions/generate-director";
import { renderRequest } from "./functions/render-request";
import { renderComplete } from "./functions/render-complete";
import { approve } from "./functions/approve";
import { saveDraft } from "./functions/save-draft";
import { regenerateSegmentWorker } from "./workers/regenerate-segment-worker";
import { generateTtsWorker } from "./workers/generate-tts-worker";
import { generateImageWorker } from "./workers/generate-image-worker";
import { generateDirectorWorker } from "./workers/generate-director-worker";
import { renderWorker } from "./workers/render-worker";

// Initialize Firebase Admin and shared libraries (catch so container can start)
try {
  initializeFirebaseAdmin();
  initializeStorage();
  initializeGemini();
  initializeValidation();
} catch (e) {
  console.error("[Functions] Init error:", e);
}

// HTTP callable functions - invoker: "public" so Cloud Run accepts the request;
// Firebase Auth is enforced inside each handler via verifyCallableAuth().
export const regenerateSegmentCallable = onCall({
  region: "us-east4",
  invoker: "public",
}, regenerateSegment);

export const generateTtsCallable = onCall({
  region: "us-east4",
  invoker: "public",
}, generateTts);

export const generateImageCallable = onCall({
  region: "us-east4",
  invoker: "public",
}, generateImage);

export const generateDirectorCallable = onCall({
  region: "us-east4",
  invoker: "public",
}, generateDirector);

export const renderRequestCallable = onCall({
  region: "us-east4",
  invoker: "public",
}, renderRequest);

export const renderCompleteCallable = onCall({
  region: "us-east4",
  invoker: "public",
}, renderComplete);

export const approveCallable = onCall({
  region: "us-east4",
  invoker: "public",
}, approve);

export const saveDraftCallable = onCall({
  region: "us-east4",
  invoker: "public",
}, saveDraft);

// Cloud Tasks HTTP handlers
export const regenerateSegmentWorkerHandler = onRequest({
  region: "us-east4",
}, regenerateSegmentWorker);

export const generateTtsWorkerHandler = onRequest({
  region: "us-east4",
}, generateTtsWorker);

export const generateImageWorkerHandler = onRequest({
  region: "us-east4",
}, generateImageWorker);

export const generateDirectorWorkerHandler = onRequest({
  region: "us-east4",
}, generateDirectorWorker);

export const renderWorkerHandler = onRequest({
  region: "us-east4",
}, renderWorker);
