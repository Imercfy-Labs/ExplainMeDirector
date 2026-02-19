# ✅ Environment Variables Setup Complete!

## Created Files

### 1. `apps/functions/.env` ✅
Firebase Functions environment variables configured with:
- ✅ Gemini API key (from your API config)
- ✅ Firebase project ID
- ✅ Service account credentials path
- ✅ Cloud Tasks queue names
- ✅ Stub render URLs

### 2. `apps/admin-web/.env.local` ✅
Frontend environment variables configured with:
- ✅ Firebase project ID
- ✅ Functions emulator enabled (`NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR=true`)
- ✅ API URL for NestJS endpoints

## Configuration Summary

### Firebase Functions (`apps/functions/.env`)

```bash
# ✅ Configured
GEMINI_API_KEY=AIzaSyDtZXj-2u3JJ3B2pMwEv1K3gqm7Um_xx2U
FIREBASE_PROJECT_ID=explainmedirector
GOOGLE_APPLICATION_CREDENTIALS=../api/explainmedirector-firebase-adminsdk-fbsvc-bda63032e7.json
GEMINI_MODEL=gemini-2.5-flash

# Cloud Tasks (all queues configured)
CLOUD_TASKS_LOCATION=us-central1
CLOUD_TASKS_QUEUE_REGENERATE_SEGMENT=regenerate-segment-queue
CLOUD_TASKS_QUEUE_GENERATE_TTS=generate-tts-queue
CLOUD_TASKS_QUEUE_GENERATE_IMAGE=generate-image-queue
CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR=generate-director-queue
CLOUD_TASKS_QUEUE_RENDER=render-queue

# Stub render
STUB_PREVIEW_MP4_URL=https://sample-videos.com/video321/mp4/720/big_buck_bunny_720p_1mb.mp4
```

### Frontend (`apps/admin-web/.env.local`)

```bash
# ✅ Configured
NEXT_PUBLIC_FIREBASE_PROJECT_ID=explainmedirector
NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR=true
NEXT_PUBLIC_API_URL=http://localhost:3001/api
```

## ✅ Verification Checklist

- [x] Firebase Functions `.env` created
- [x] Frontend `.env.local` created
- [x] Gemini API key configured
- [x] Firebase project ID set
- [x] Service account path configured
- [x] Functions emulator enabled for frontend
- [x] All Cloud Tasks queues named

## 🚀 Ready to Use

The environment variables are now set up! The Firebase Functions emulator (currently running) will automatically use these values.

### To Test:

1. **Functions are already running** on port 5001
2. **Start the frontend**:
   ```bash
   cd apps/admin-web
   npm run dev
   ```
3. **Frontend will connect to Functions emulator** automatically (because `NEXT_PUBLIC_USE_FUNCTIONS_EMULATOR=true`)

## 📝 Notes

- **`.env` files are gitignored** - Your secrets are safe
- **Service account path** is relative to `apps/functions/` directory
- **Emulator mode** is enabled for local development
- **Production**: Set these in Firebase Console when deploying

## 🔄 Restart Required?

The Firebase Functions emulator should pick up the `.env` file automatically. If you need to restart:

1. Stop the current emulator (Ctrl+C)
2. Run again: `cd apps/functions && npm run serve`

---

**Everything is configured and ready!** 🎉
