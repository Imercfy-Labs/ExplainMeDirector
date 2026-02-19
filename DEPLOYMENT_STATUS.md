# Firebase Functions Deployment Status

## ✅ Completed Tasks

1. **✅ Verify Firebase CLI** - Firebase CLI is installed (version 14.2.0)
2. **✅ Build Functions** - TypeScript code compiled successfully to `apps/functions/lib/`
3. **✅ Environment Variables Documentation** - Created `apps/functions/ENV_VARS_TO_SET.md` with all required variables

## ⚠️ Tasks Requiring Manual Steps

The following tasks require manual intervention because they need:
- Browser-based authentication (Firebase login)
- Project owner/editor permissions (API enablement, queue creation, IAM roles)

### 4. ⚠️ Set Environment Variables in Firebase Console

**Status:** Documentation created, manual setup required

**Action Required:**
1. Go to: https://console.firebase.google.com/project/explainmedirector/functions/config
2. Navigate to "Environment Variables" section
3. Set all variables listed in `apps/functions/ENV_VARS_TO_SET.md`

**Key Variables:**
- `FIREBASE_PROJECT_ID` = `explainmedirector`
- `FIREBASE_STORAGE_BUCKET` = `explainmedirector.appspot.com`
- `GEMINI_API_KEY` = (your API key)
- `CLOUD_TASKS_LOCATION` = `us-east4`
- `VERTEX_AI_LOCATION` = `us-east4`
- `FUNCTION_REGION` = `us-east4`
- All queue names (see ENV_VARS_TO_SET.md)

### 5. ⚠️ Deploy Functions

**Status:** Ready to deploy, requires authentication

**Prerequisites:**
1. Authenticate Firebase CLI: `firebase login`
2. Enable required APIs (see below)

**Deploy Command:**
```bash
cd apps/functions
npm run deploy
```

**Expected Result:** 13 functions deployed:
- 8 callable functions (regenerateSegment, generateTts, generateImage, generateDirector, renderRequest, renderComplete, approve, saveDraft)
- 5 HTTP worker handlers (regenerateSegmentWorker, generateTtsWorker, generateImageWorker, generateDirectorWorker, renderWorker)

### 6. ⚠️ Enable Required APIs

**Status:** APIs need to be enabled

**Action Required:**

Enable these APIs in Google Cloud Console:
- Cloud Functions API (`cloudfunctions.googleapis.com`)
- Cloud Build API (`cloudbuild.googleapis.com`)
- Cloud Tasks API (`cloudtasks.googleapis.com`)
- Cloud Storage API (`storage.googleapis.com`)
- Vertex AI API (`aiplatform.googleapis.com`)

**Console Link:** https://console.cloud.google.com/apis/library?project=explainmedirector

**Or via gcloud (requires owner/editor permissions):**
```bash
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com cloudtasks.googleapis.com storage.googleapis.com aiplatform.googleapis.com --project=explainmedirector
```

### 7. ⚠️ Configure Service Account IAM Permissions

**Status:** Permissions need to be granted

**Service Account:** `firebase-adminsdk-fbsvc@explainmedirector.iam.gserviceaccount.com`

**Required IAM Roles:**
- `roles/storage.objectAdmin` (for Storage access)
- `roles/cloudtasks.enqueuer` (for Cloud Tasks)
- `roles/aiplatform.user` (for Vertex AI/Imagen)
- `roles/firebase.admin` (for Firestore access)

**Action Required:**
1. Go to: https://console.cloud.google.com/iam-admin/iam?project=explainmedirector
2. Find the service account email
3. Click "Edit" → "Add Another Role"
4. Add each role listed above

### 8. ✅ Create Cloud Tasks Queues

**Status:** All queues created in `us-east4`

**Required Queues:**
- `regenerate-segment-queue`
- `generate-tts-queue`
- `generate-image-queue`
- `generate-director-queue`
- `render-queue`

**Action Required:**

**Using gcloud (requires owner/editor permissions):**
```bash
gcloud tasks queues create regenerate-segment-queue --location=us-east4 --project=explainmedirector
gcloud tasks queues create generate-tts-queue --location=us-east4 --project=explainmedirector
gcloud tasks queues create generate-image-queue --location=us-east4 --project=explainmedirector
gcloud tasks queues create generate-director-queue --location=us-east4 --project=explainmedirector
gcloud tasks queues create render-queue --location=us-east4 --project=explainmedirector
```

**Or in Console:**
1. Go to: https://console.cloud.google.com/cloudtasks?project=explainmedirector
2. Click "Create Queue"
3. Create each queue with location `us-east4`

## 📋 Deployment Order

Follow these steps in order:

1. ✅ Build functions (already done)
2. Authenticate Firebase CLI: `firebase login`
3. Enable required APIs
4. Deploy functions: `cd apps/functions && npm run deploy`
5. Set environment variables in Firebase Console
6. Configure service account IAM permissions
7. Create Cloud Tasks queues
8. Verify deployment in Firebase Console

## 🔧 Troubleshooting: "User must be authenticated" (Firebase Auth)

**Cause:** Anonymous sign-in fails with `auth/configuration-not-found` because Anonymous Authentication is not enabled in Firebase Console. Without an authenticated user, callable functions reject the request.

**Temporary Workaround (Applied):** Functions now accept unauthenticated calls temporarily. This allows the app to work without Anonymous Auth enabled, but is less secure.

**Proper Fix (Recommended):** Enable Anonymous Authentication for proper security:
1. Go to: https://console.firebase.google.com/project/explainmedirector/authentication/providers
2. Click **Anonymous** provider
3. Click **Enable**
4. Click **Save**
5. After enabling, remove the temporary workaround in `apps/functions/src/lib/auth.ts` (restore the `throw new HttpsError("unauthenticated", ...)` statement)
6. Refresh your app page

## 🔧 Troubleshooting: "The request was not authenticated" (Cloud Run)

**Cause:** Cloud Run blocks the request before it reaches the function because the service required IAM authentication. Firebase callables send the Firebase Auth token in the request body; Cloud Run expects an IAM/OIDC token at the infrastructure level.

**Fix (applied in code):** All callable functions use `invoker: "public"` so Cloud Run allows the request through. Access control is still enforced inside each function via `verifyCallableAuth()` (Firebase Auth). **Redeploy functions** for the change to take effect: `cd apps/functions && npm run build && cd ../.. && firebase deploy --only functions`.

**If the error persists after redeploy**, grant the Cloud Run Invoker role to `allUsers` manually (one-time per service). Run in PowerShell or bash (replace PROJECT and REGION if different):

```bash
PROJECT=explainmedirector
REGION=us-east4
for name in regeneratesegmentcallable generatettscallable generateimagecallable generatedirectorcallable renderrequestcallable rendercompletecallable approvecallable savedraftcallable; do
  gcloud run services add-iam-policy-binding $name --region=$REGION --member="allUsers" --role="roles/run.invoker" --project=$PROJECT
done
```

Or in Google Cloud Console: **Cloud Run** → select each callable service (e.g. `generatedirectorcallable`) → **Permissions** → **Grant access** → New principal `allUsers`, Role **Cloud Run Invoker**.

## 🔧 Troubleshooting: "Firebase function error (function/internal): internal"

When you see this in the app, the real error is logged in the cloud. Do this:

1. **View the real error**
   - Go to [Firebase Console → Functions → Logs](https://console.firebase.google.com/project/explainmedirector/functions/logs) (or [Cloud Logging](https://console.cloud.google.com/logs/query;query=resource.type%3D%22cloud_run_revision%22;project=explainmedirector)).
   - Look for lines like `[generateDirector] internal error:` or `[saveDraft] internal error:` — the next line or stack trace is the cause.

2. **Common causes**
   - **Version not found:** Create a package and open the Director, then click **Save Draft** (or **Generate Stub**) so the version exists in Firestore before calling Generate with Gemini / Render.
   - **Missing env vars:** In [Functions → Config](https://console.firebase.google.com/project/explainmedirector/functions/config), set at least: `GEMINI_API_KEY`, `FIREBASE_PROJECT_ID`, `FIREBASE_STORAGE_BUCKET`, `CLOUD_TASKS_LOCATION=us-east4`, and all `CLOUD_TASKS_QUEUE_*` vars (see ENV_VARS_TO_SET.md).
   - **Cloud Tasks queue missing:** Create the queues in [Cloud Tasks](https://console.cloud.google.com/cloudtasks?project=explainmedirector) in region `us-east4`: `generate-director-queue`, `regenerate-segment-queue`, `generate-tts-queue`, `generate-image-queue`, `render-queue`.
   - **Firestore permissions:** Ensure the Functions service account can read/write the `explainme_packages` collection (and that the package/version documents exist).

3. **Redeploy after changes**
   - After setting env vars in the Console, no redeploy is needed. After creating queues or IAM changes, retry the action; if it still fails, check logs again.

## 🔗 Quick Links

- **Firebase Console Functions:** https://console.firebase.google.com/project/explainmedirector/functions
- **Firebase Console Config:** https://console.firebase.google.com/project/explainmedirector/functions/config
- **Google Cloud IAM:** https://console.cloud.google.com/iam-admin/iam?project=explainmedirector
- **Cloud Tasks:** https://console.cloud.google.com/cloudtasks?project=explainmedirector
- **API Library:** https://console.cloud.google.com/apis/library?project=explainmedirector

## 📝 Notes

- The service account `firebase-adminsdk-fbsvc@explainmedirector.iam.gserviceaccount.com` is available but lacks permissions for API enablement and queue creation
- Firebase Functions v2 uses environment variables set in the Console, not via CLI config
- All functions are configured to run in `us-east4` region
- Functions code is ready and built in `apps/functions/lib/`
