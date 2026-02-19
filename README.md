# ExplainMe Director Module

One-day build: Director UI + Nest.js API + Firebase Firestore + BullMQ stub render.

## Prerequisites

- Node.js 18+
- Redis (for BullMQ)
- Firebase project (or use [Firestore emulator](https://firebase.google.com/docs/emulator-suite/connect_firestore))

## Setup

```bash
# Install dependencies (from repo root)
npm install

# Build shared package
npm run build:shared
```

## Environment

### API (`apps/api`)

Create `apps/api/.env` or set:

- `GOOGLE_APPLICATION_CREDENTIALS` — path to Firebase service account JSON (optional if using emulator)
- `FIREBASE_PROJECT_ID` — Firebase project ID (optional; defaults to `demo-explainme`)
- `FIRESTORE_EMULATOR_HOST=localhost:8080` — use Firestore emulator
- `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD` — Redis for BullMQ (defaults: localhost:6379)
- `STUB_PREVIEW_MP4_URL` — URL to a sample MP4 for stub render (e.g. Big Buck Bunny sample)
- `STUB_CAPTIONS_VTT_URL` — optional sample VTT URL
- `GEMINI_API_KEY` or `GOOGLE_API_KEY` — Google Gemini API key for **Generate with Gemini** (optional; use **Generate Stub** otherwise)
- `GEMINI_MODEL` — optional; defaults to `gemini-1.5-flash`
- `FIREBASE_STORAGE_BUCKET` — optional; for uploading preview/assets to Firebase Storage
- `PORT` — API port (default 3001)

### Admin Web (`apps/admin-web`)

- `NEXT_PUBLIC_API_URL` — API base URL (default `http://localhost:3001/api`)
- `NEXT_PUBLIC_FIREBASE_PROJECT_ID` — Firebase project ID (default `explainmedirector`)
- `NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR` — Set to `true` to use Firebase Functions emulator (default `false`)

## Run locally

**Terminal 1 — API:**

```bash
cd apps/api && npm run start:dev
```

**Terminal 2 — Admin web:**

```bash
cd apps/admin-web && npm run dev
```

**Optional — Firestore emulator:**

```bash
firebase emulators:start --only firestore
# set FIRESTORE_EMULATOR_HOST=localhost:8080 for apps/api
```

**Optional — Redis:** Ensure Redis is running (e.g. `redis-server` or Docker).

## Create a package and open Director

1. Create a package (and version 1):

```bash
curl -X POST http://localhost:3001/api/explain-me/packages \
  -H "Content-Type: application/json" \
  -d '{"tenantId":"t1","subjectId":"science","grade":4,"lessonId":"L1","conceptId":"C1","language":"en"}'
```

Response: `{"packageId":"pkg_xxx","version":1,"status":"DRAFT"}`

2. Open in browser: `http://localhost:3000/admin/explainme/<packageId>/v/1/director`

3. Click **Generate with Gemini** (with `GEMINI_API_KEY` set) or **Generate Stub Draft**, then edit segments, **Save Draft**, **Approve**, **Render & Publish**. After ~5s the stub worker sets the preview URL and the video appears. Use **Export manifest** to download Director JSON + metadata.

## Structure

- `apps/api` — Nest.js API (ExplainMe: packages, versions, jobs, generate-director via Gemini, save draft, approve, render, export; Firebase Firestore + optional Storage; BullMQ render queue + stub worker)
- `apps/admin-web` — Next.js Director page (Timeline, Preview, Inspector)
- `packages/shared` — Director JSON schema, types, quality validators
- `docs/cursor` — Cursor AI spec files
- `docs/ui` — UI spec and design tokens
