# Firebase Functions Deployment Instructions

## Current Status

✅ Firebase CLI installed (version 14.2.0)
✅ Functions code built successfully
✅ Service account credentials available
⚠️ Firebase CLI authentication required (needs browser)
⚠️ APIs may need to be enabled

## Steps to Complete Deployment

### 1. Authenticate Firebase CLI

Run the following command and complete the browser authentication:

```bash
firebase login
```

This will open a browser window for you to authenticate with your Google account.

### 2. Enable Firebase Storage (required for Generate Audio / Generate Image)

If you see "The specified bucket does not exist" (404), the default Storage bucket has not been created yet.

1. Open **Firebase Console**: https://console.firebase.google.com/project/explainmedirector/storage
2. Click **Get started** (or **Create bucket** if you see it).
3. Choose **Start in production mode** or **Test mode** as needed, then complete the flow. This creates the default bucket `explainmedirector.appspot.com`.

Without this step, Generate Audio and Generate Image will fail with a 404 bucket error.

### 3. Enable Required APIs

Ensure these APIs are enabled in Google Cloud Console:

- Cloud Functions API (`cloudfunctions.googleapis.com`)
- Cloud Build API (`cloudbuild.googleapis.com`)
- Cloud Tasks API (`cloudtasks.googleapis.com`)
- Cloud Storage API (`storage.googleapis.com`)
- Vertex AI API (`aiplatform.googleapis.com`)

**To enable APIs:**
1. Go to: https://console.cloud.google.com/apis/library?project=explainmedirector
2. Search for each API and click "Enable"

Or use gcloud (requires project owner/editor permissions):

```bash
gcloud services enable cloudfunctions.googleapis.com cloudbuild.googleapis.com cloudtasks.googleapis.com storage.googleapis.com aiplatform.googleapis.com --project=explainmedirector
```

### 4. Set Environment Variables

After deployment, set environment variables in Firebase Console:

**Go to:** Firebase Console → Functions → Configuration → Environment Variables

See `apps/functions/ENV_VARS_TO_SET.md` for the complete list of required variables.

**Note:** For Gen 2, set variables in **Google Cloud Console → Cloud Run** → select the function service (e.g. `generateTtsWorkerHandler`) → Edit & deploy new revision → Variables & secrets. Add `FIREBASE_STORAGE_BUCKET=explainmedirector.appspot.com` if needed. If you completed step 2 (Enable Firebase Storage), the code will use the default bucket automatically.

### 5. Deploy Functions

Once authenticated and APIs are enabled:

```bash
cd apps/functions
npm run deploy
```

### 6. Configure Service Account Permissions

The service account `firebase-adminsdk-fbsvc@explainmedirector.iam.gserviceaccount.com` needs these IAM roles:

- `roles/storage.objectAdmin` (for Storage access)
- `roles/cloudtasks.enqueuer` (for Cloud Tasks)
- `roles/aiplatform.user` (for Vertex AI/Imagen)
- `roles/firebase.admin` (for Firestore access)

**To grant roles:**
1. Go to: https://console.cloud.google.com/iam-admin/iam?project=explainmedirector
2. Find the service account email
3. Click "Edit" → "Add Another Role"
4. Add each role listed above

### 7. Create Cloud Tasks Queues

Create these queues in Cloud Tasks:

- `regenerate-segment-queue`
- `generate-tts-queue`
- `generate-image-queue`
- `generate-director-queue`
- `render-queue`

**Using gcloud:**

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

**Note:** All queues have already been created in `us-east4`.

## Verification

After deployment, verify functions appear in Firebase Console:

https://console.firebase.google.com/project/explainmedirector/functions

You should see 13 functions:
- 8 callable functions
- 5 HTTP worker handlers
