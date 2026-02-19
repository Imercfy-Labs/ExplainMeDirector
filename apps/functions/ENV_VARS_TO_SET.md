# Environment Variables to Set in Firebase Console

After deploying functions, set these environment variables in Firebase Console:

**Go to:** Firebase Console → Functions → Configuration → Environment Variables

## Required Environment Variables

| Variable Name | Value | Notes |
|--------------|-------|-------|
| `FIREBASE_PROJECT_ID` | `explainmedirector` | Required |
| `FIREBASE_STORAGE_BUCKET` | `explainmedirector.appspot.com` | Or your custom bucket name |
| `GEMINI_API_KEY` | `your-gemini-api-key` | Required for generate-director |
| `GOOGLE_API_KEY` | `your-google-api-key` | Alternative to GEMINI_API_KEY |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Optional, defaults to gemini-2.5-flash |
| `CLOUD_TASKS_LOCATION` | `us-east4` | Required for Cloud Tasks |
| `CLOUD_TASKS_QUEUE_REGENERATE_SEGMENT` | `regenerate-segment-queue` | Required |
| `CLOUD_TASKS_QUEUE_GENERATE_TTS` | `generate-tts-queue` | Required |
| `CLOUD_TASKS_QUEUE_GENERATE_IMAGE` | `generate-image-queue` | Required |
| `CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR` | `generate-director-queue` | Required |
| `CLOUD_TASKS_QUEUE_RENDER` | `render-queue` | Required |
| `VERTEX_AI_LOCATION` | `us-east4` | Required for image generation |
| `FUNCTION_REGION` | `us-east4` | Required for function URLs |
| `IMAGEN_MODEL` | `imagen-3.0-generate-001` | Optional, defaults to imagen-3.0-generate-001 |
| `RENDERER_SERVICE_URL` | `https://your-renderer-url.run.app` | If using Cloud Run renderer |

## Important Notes

- Do NOT set `FIREBASE_STORAGE_EMULATOR_HOST` in production (it's only for local emulator)
- Do NOT set `GOOGLE_APPLICATION_CREDENTIALS` in Firebase Console (it's only for local development)
- After setting variables, you may need to redeploy functions for them to take effect
