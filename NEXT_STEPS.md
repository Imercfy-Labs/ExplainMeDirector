# Next Steps for Firebase Functions Deployment

## ✅ Completed Tasks

1. ✅ **Firebase CLI Verified** - Installed (v14.2.0)
2. ✅ **Functions Built** - TypeScript compiled successfully
3. ✅ **APIs Enabled** - Cloud Functions, Cloud Build, and Cloud Tasks APIs enabled
4. ✅ **Cloud Tasks Queues Created** - All 5 queues created:
   - `regenerate-segment-queue`
   - `generate-tts-queue`
   - `generate-image-queue`
   - `generate-director-queue`
   - `render-queue`
5. ✅ **Service Account Permissions Configured** - All required IAM roles granted:
   - `roles/storage.objectAdmin`
   - `roles/cloudtasks.enqueuer`
   - `roles/aiplatform.user`
   - `roles/firebase.admin`

## 🔐 Required: Authenticate Firebase CLI

Firebase CLI requires browser-based authentication. Run:

```bash
firebase login
```

This will open a browser window. Complete the authentication process.

## 🚀 Deploy Functions

After authentication, deploy the functions:

```bash
cd apps/functions
npm run deploy
```

This will deploy all 13 functions:
- 8 callable functions
- 5 HTTP worker handlers

## ⚙️ Set Environment Variables

After deployment, set environment variables in Firebase Console:

1. Go to: https://console.firebase.google.com/project/explainmedirector/functions/config
2. Click on "Environment Variables" tab
3. Add all variables from `apps/functions/ENV_VARS_TO_SET.md`

**Critical Variables:**
- `FIREBASE_PROJECT_ID` = `explainmedirector`
- `FIREBASE_STORAGE_BUCKET` = `explainmedirector.appspot.com`
- `GEMINI_API_KEY` = (your API key)
- `CLOUD_TASKS_LOCATION` = `us-east4`
- `VERTEX_AI_LOCATION` = `us-east4`
- `FUNCTION_REGION` = `us-east4`
- All queue names (see ENV_VARS_TO_SET.md)

## ✅ Verify Deployment

After deployment and setting environment variables:

1. Check Firebase Console: https://console.firebase.google.com/project/explainmedirector/functions
2. You should see all 13 functions listed
3. Test a function using the "Test" button in the console

## 📋 Summary

**Ready to deploy:** ✅
**Prerequisites met:** ✅
**Action needed:** Authenticate Firebase CLI and deploy
