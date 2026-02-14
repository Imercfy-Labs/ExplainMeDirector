# ExplainMe Director Module (Web Admin) — 1-Day Build

## Goal

Implement the ExplainMe Director module in the admin web app with Nest.js API backend. The module manages:

- package/version creation
- director JSON draft editing (segments/shot/visual prompts)
- validation (Ajv schema + quality validators)
- approve/lock
- render request (BullMQ job)
- preview MP4 playback when available

## Tech stack

- **Frontend:** Next.js (TypeScript), Tailwind (or existing UI kit)
- **Backend:** Nest.js (TypeScript), Firebase Firestore, Redis (BullMQ)
- **Validation:** Ajv (schema), custom quality validators
- **Storage:** S3/MinIO signed URL (can stub)
- **Rendering:** STUB worker in 1-day scope (simulates MP4 output)

## Deliverables by end of day

1. `/admin/explainme/:packageId/v/:version/director` page functional:
   - Timeline segments
   - Inspector editing (narration/subtitles/shot type/camera/transitions/visual prompt)
   - Save draft
   - Validate warnings shown
   - Approve locks
   - Render triggers job
   - Preview shows mp4Url when job completes

2. API endpoints implemented (see 03_api_contracts.md)

3. Firestore collections + repository layer (see 02_db_design.md)

## Non-goals today

- Real LLM/TTS/image/video generation
- Real Unreal rendering integration
- Asset library search (stub list)
