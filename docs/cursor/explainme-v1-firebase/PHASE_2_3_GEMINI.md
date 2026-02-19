# Phase 2 & Phase 3 — Using Google Gemini (per Document)

## Phase 2 — Move Gemini usage to Firebase Functions (45–60 min)

**Goal:** Never call Gemini from frontend. Keep API key server-side.

**Steps:**

1. **Create Firebase Functions (HTTP callable endpoints):**
   - `POST /api/explainme/generate-director` — calls **Google Gemini API** to generate Director JSON
   - `POST /api/explainme/regenerate-segment` — regenerates a single segment using **Gemini**
   - `POST /api/explainme/generate-tts` — generates text-to-speech audio (future)
   - `POST /api/explainme/generate-image` — generates images from asset prompts (future)
   - `POST /api/explainme/render-request` — queues render job
   - `POST /api/explainme/render-complete` — worker callback when render finishes

2. **Functions validate:**
   - User auth (Firebase Auth)
   - Role (admin/creator)
   - Payload schema
   - Then call **Google Gemini API** (not OpenAI)

**Configuration:**
- `GEMINI_API_KEY` or `GOOGLE_API_KEY` environment variable (server-side only)
- `GEMINI_MODEL` (optional, defaults to `gemini-2.5-flash`)

**Outcome:** Secure generation with **Gemini** + consistent output.

---

## Phase 3 — Add "Jobs" + Queue (Cloud Tasks) (45–60 min)

**Goal:** Use Cloud Tasks for reliable retries.

**Steps:**

1. **Use Cloud Tasks for reliable retries.**
   Create tasks for:
   - `DIRECTOR_GENERATE` — Gemini generates Director JSON
   - `SEGMENT_REGENERATE` — Gemini regenerates a segment
   - `TTS_GENERATE` — Generate audio (future)
   - `IMAGE_GENERATE` — Generate images (future)
   - `RENDER_PREVIEW` / `RENDER_PUBLISH` — Render video

2. **Every job writes to:**
   `packages/{packageId}/versions/{version}/jobs/{jobId}`:
   - `type` — job type (DIRECTOR_GENERATE, RENDER, etc.)
   - `status` — QUEUED | RUNNING | SUCCEEDED | FAILED
   - `attempts` — retry count
   - `progress` — progress percentage
   - `logs[]` — array of log messages with timestamps
   - `createdAt` — timestamp
   - `updatedAt` — timestamp

3. **Frontend polls version + jobs OR uses Firestore realtime listener.**

**Outcome:** Stable background processing with retries.

---

## Notes

- **Current implementation:** Uses NestJS (instead of Firebase Functions) and BullMQ (instead of Cloud Tasks), but provides the same functionality
- **Gemini integration:** See `04_gemini_prompt_and_parsing.md` for details on prompt templates, JSON parsing, validation, and repair flow
- **API endpoints:** See `03_functions_api.md` for endpoint specifications (map "Functions" to NestJS endpoints)
