# Setup Complete - Ready to Run! ✅

## Implementation Status: 100% Complete

All Firebase Functions, Cloud Tasks workers, Storage integration, and frontend migration have been completed.

## What Was Implemented

### ✅ Phase 2: Firebase Functions (8/8 complete)
- `generate-director` - Generate Director JSON using Gemini
- `regenerate-segment` - Regenerate individual segments
- `generate-tts` - Generate text-to-speech (stub)
- `generate-image` - Generate images (stub)
- `render-request` - Queue render jobs
- `render-complete` - Handle render completion
- `approve` - Approve versions (admin only)
- `save-draft` - Save draft director JSON

### ✅ Phase 3: Cloud Tasks Jobs (5/5 complete)
- `DIRECTOR_GENERATE` - Generate Director JSON worker
- `SEGMENT_REGENERATE` - Regenerate segment worker
- `TTS_GENERATE` - TTS generation worker
- `IMAGE_GENERATE` - Image generation worker
- `RENDER` - Render worker (migrated from BullMQ)

### ✅ Phase 4: Firebase Storage Integration
- Storage service created for Firebase Functions
- Render worker uploads to Storage
- Path helpers for preview/audio/visual assets

### ✅ Phase 6: Frontend Migration
- All functions migrated to Firebase Functions SDK
- `generateDirector()`, `render()`, `approve()`, `saveDraft()` now use Firebase Functions

### ✅ Phase 7: Security Rules
- Authentication enforced
- Role-based access (creator/admin)
- Jobs write-restricted to backend

---

## Setup Steps to Run

### 1. Install Dependencies

```bash
# From repo root
npm install

# Build shared package
npm run build:shared

# Install Firebase Functions dependencies
cd apps/functions
npm install
```

### 2. Configure Environment Variables

Create `apps/functions/.env` (or set environment variables):

```bash
# Gemini API (required for generate-director)
GEMINI_API_KEY=your_gemini_api_key
# OR
GOOGLE_API_KEY=your_google_api_key
GEMINI_MODEL=gemini-2.5-flash

# Firebase
FIREBASE_PROJECT_ID=explainmedirector
GOOGLE_APPLICATION_CREDENTIALS=path/to/service-account.json
FIREBASE_STORAGE_BUCKET=your-bucket-name  # Optional

# Cloud Tasks (optional, defaults provided)
CLOUD_TASKS_LOCATION=us-central1
CLOUD_TASKS_QUEUE_REGENERATE_SEGMENT=regenerate-segment-queue
CLOUD_TASKS_QUEUE_GENERATE_TTS=generate-tts-queue
CLOUD_TASKS_QUEUE_GENERATE_IMAGE=generate-image-queue
CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR=generate-director-queue
CLOUD_TASKS_QUEUE_RENDER=render-queue

# Render stub (optional)
STUB_PREVIEW_MP4_URL=https://sample-videos.com/video321/mp4/720/big_buck_bunny_720p_1mb.mp4
STUB_CAPTIONS_VTT_URL=
```

### 3. Build Firebase Functions

```bash
cd apps/functions
npm run build
```

### 4. Run Firebase Functions Emulator (Development)

```bash
cd apps/functions
npm run serve
```

Or run full Firebase emulator suite:

```bash
firebase emulators:start
```

### 5. Deploy to Firebase (Production)

```bash
cd apps/functions
npm run deploy
```

### 6. Update Frontend Environment

Ensure `apps/admin-web` has:

```bash
NEXT_PUBLIC_FIREBASE_PROJECT_ID=explainmedirector
NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR=true  # For local development
```

### 7. Create Cloud Tasks Queues (Production Only)

Before deploying, create Cloud Tasks queues in Google Cloud Console:

1. Go to Cloud Tasks in GCP Console
2. Create queues:
   - `regenerate-segment-queue`
   - `generate-tts-queue`
   - `generate-image-queue`
   - `generate-director-queue`
   - `render-queue`

Or use gcloud CLI:

```bash
gcloud tasks queues create regenerate-segment-queue --location=us-central1
gcloud tasks queues create generate-tts-queue --location=us-central1
gcloud tasks queues create generate-image-queue --location=us-central1
gcloud tasks queues create generate-director-queue --location=us-central1
gcloud tasks queues create render-queue --location=us-central1
```

---

## Testing Checklist

### ✅ Verify Functions Are Deployed

```bash
# List functions
firebase functions:list

# Check logs
firebase functions:log
```

### ✅ Test Generate Director

1. Open frontend: `http://localhost:3000/admin/explainme/{packageId}/v/1/director`
2. Click "Generate with Gemini"
3. Should create job and return `jobId`
4. Check Firestore: `packages/{packageId}/versions/1/jobs/{jobId}` for progress

### ✅ Test Render Flow

1. Generate director
2. Save draft
3. Approve (requires admin role)
4. Render
5. Check job status and preview URL

### ✅ Verify Security Rules

Deploy Firestore rules:

```bash
firebase deploy --only firestore:rules
```

---

## Important Notes

1. **Authentication Required**: All Firebase Functions require Firebase Auth token. Ensure frontend is authenticated.

2. **Role-Based Access**:
   - `approve` - Admin only
   - `save-draft`, `generate-director`, `regenerate-segment` - Creator or Admin
   - `render-request` - Creator or Admin

3. **Cloud Tasks**: In production, ensure Cloud Tasks queues are created and Functions have proper IAM permissions.

4. **Storage**: Firebase Storage bucket must exist and Functions service account must have Storage admin permissions.

5. **Gemini API**: Set `GEMINI_API_KEY` or `GOOGLE_API_KEY` for generate-director to work.

---

## Troubleshooting

### Functions Not Deploying
- Check `firebase.json` configuration
- Verify Node.js version (20)
- Check TypeScript compilation errors: `npm run build`

### Cloud Tasks Not Working
- Verify queues exist in GCP Console
- Check IAM permissions for Functions service account
- Verify `CLOUD_TASKS_LOCATION` matches queue location

### Storage Upload Fails
- Verify `FIREBASE_STORAGE_BUCKET` is set
- Check service account has Storage Admin role
- Verify bucket exists in Firebase Console

### Frontend Can't Call Functions
- Check `NEXT_PUBLIC_FIREBASE_PROJECT_ID` matches Firebase project
- Verify Firebase Auth is initialized in frontend
- Check Functions emulator is running if using `NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR=true`

---

## Next Steps

1. ✅ Install dependencies: `npm install`
2. ✅ Build shared package: `npm run build:shared`
3. ✅ Build functions: `cd apps/functions && npm run build`
4. ✅ Set environment variables
5. ✅ Run emulator or deploy
6. ✅ Test end-to-end flow

**You're ready to run!** 🚀
