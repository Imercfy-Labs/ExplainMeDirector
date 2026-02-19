# Debugging 400 Bad Request Error for generateDirectorCallable

## Quick Diagnosis

Run the configuration check script:
```bash
cd apps/functions
npm run check-config
```

This will verify:
- ✅ GEMINI_API_KEY is set
- ✅ Prompt files exist
- ✅ Cloud Tasks configuration
- ✅ Other required environment variables

## Common Causes and Fixes

### 1. Missing GEMINI_API_KEY (Most Common)

**Symptoms:**
- Error: `Gemini API not configured: GEMINI_API_KEY or GOOGLE_API_KEY environment variable not set`
- Status: `failed-precondition` (400)

**Fix:**

#### For Production (Firebase Functions):
1. Go to: https://console.firebase.google.com/project/explainmedirector/functions/config
2. Navigate to "Environment Variables" section
3. Click "Add variable"
4. Name: `GEMINI_API_KEY`
5. Value: Your Gemini API key
6. Click "Save"
7. Redeploy functions:
   ```bash
   cd apps/functions
   npm run deploy
   ```

#### For Local Development (Emulator):
1. Add to `apps/functions/.env`:
   ```bash
   GEMINI_API_KEY=your-api-key-here
   ```
2. Restart the emulator

### 2. Missing Required Fields

**Symptoms:**
- Error: `Missing required fields: [field names]`
- Status: `invalid-argument` (400)

**Fix:**
- Ensure the frontend sends all required fields:
  - `packageId` (string)
  - `version` (number)
  - `subject` (string)
  - `grade` (number)
  - `lessonTitle` (string)
  - `conceptTitle` (string)
  - `language` (string)
  - `targetDurationSec` (number)
  - `conceptText` (string)

**Check:** Open browser console and look for `[handleGenerateDirector]` logs to see what's being sent.

### 3. Invalid Field Types

**Symptoms:**
- Error: `Invalid field types: version (expected number, got string)`
- Status: `invalid-argument` (400)

**Fix:**
- Ensure numeric fields (`version`, `grade`, `targetDurationSec`) are sent as numbers, not strings
- Check frontend code in `apps/admin-web/app/admin/explainme/[packageId]/v/[version]/director/page.tsx`

### 4. Version Status Issue

**Symptoms:**
- Error: `Version status is "APPROVED", but only DRAFT or NEEDS_REVIEW versions can generate director`
- Status: `failed-precondition` (400)

**Fix:**
- The version must be in `DRAFT` or `NEEDS_REVIEW` status
- If the version is `APPROVED` or `RENDERING`, you cannot regenerate the director
- Create a new version or change the status back to `DRAFT`

### 5. Version Not Found

**Symptoms:**
- Error: `Version [packageId]/v[version] not found: [error message]`
- Status: `failed-precondition` (400)

**Fix:**
- Ensure the version exists in Firestore
- Check that `packageId` and `version` are correct
- Verify Firestore permissions allow reading version documents

### 6. Cloud Tasks Queue Issue

**Symptoms:**
- Error: `Cloud Tasks queue "generate-director-queue" does not exist`
- Status: `failed-precondition` (400)

**Fix:**

#### Step 1: Create the Queue in Correct Region

The queue **must** be created in the `us-east4` region to match your function configuration.

**Option A: Using Cloud Console (Recommended for first-time setup)**

1. Navigate to Cloud Tasks Console:
   - Direct link: https://console.cloud.google.com/cloudtasks/queue/add?project=explainmedirector&location=us-east4
   - Or go to: https://console.cloud.google.com/cloudtasks?project=explainmedirector
   - Click **"Create Queue"**

2. Configure the queue:
   - **Queue name**: `generate-director-queue` (exact name required)
   - **Location**: Select `us-east4` (critical - must match function region)
   - **Task timeout**: Default (30 minutes) is fine
   - **Retry configuration**: Default settings are fine
   - Click **"Create"**

3. Repeat for all required queues:
   - `generate-director-queue`
   - `generate-tts-queue`
   - `generate-image-queue`
   - `regenerate-segment-queue`
   - `render-queue`

**Option B: Using gcloud CLI**

```bash
# Set variables
PROJECT_ID=explainmedirector
LOCATION=us-east4

# Create generate-director-queue
gcloud tasks queues create generate-director-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID

# Create other queues similarly
gcloud tasks queues create generate-tts-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID

gcloud tasks queues create generate-image-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID

gcloud tasks queues create regenerate-segment-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID

gcloud tasks queues create render-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID
```

#### Step 2: Grant Service Account Permissions

The Functions service account needs permission to enqueue tasks:

1. Go to [IAM & Admin - IAM](https://console.cloud.google.com/iam-admin/iam?project=explainmedirector)
2. Find: `explainmedirector@appspot.gserviceaccount.com`
3. Click **"Edit"** (pencil icon)
4. Click **"Add Another Role"**
5. Select: `Cloud Tasks Enqueuer` (`roles/cloudtasks.enqueuer`)
6. Click **"Save"**

**Or using gcloud CLI:**

```bash
PROJECT_ID=explainmedirector
SERVICE_ACCOUNT="${PROJECT_ID}@appspot.gserviceaccount.com"

gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:${SERVICE_ACCOUNT}" \
  --role="roles/cloudtasks.enqueuer"
```

#### Step 3: Verify Queue Creation

Verify the queue exists in the correct region:

```bash
# List all queues
gcloud tasks queues list --location=us-east4 --project=explainmedirector

# Describe specific queue
gcloud tasks queues describe generate-director-queue \
  --location=us-east4 \
  --project=explainmedirector
```

#### Step 4: Verify Environment Variable

Ensure `CLOUD_TASKS_LOCATION=us-east4` is set:
- Check `.env` file: `CLOUD_TASKS_LOCATION=us-east4`
- For production: Verify in Firebase Functions config

**Common Mistakes:**
- ❌ Creating queue in wrong region (e.g., `us-central1` instead of `us-east4`)
- ❌ Queue name typo (must match exactly: `generate-director-queue`)
- ❌ Missing service account permissions
- ❌ `CLOUD_TASKS_LOCATION` environment variable not set or incorrect

**For detailed setup instructions, see:** `apps/functions/SETUP_CLOUD_TASKS.md`

## Checking Cloud Logging

To see detailed error logs:

1. Go to: https://console.cloud.google.com/logs/query?project=explainmedirector
2. Filter by:
   - Resource type: `cloud_run_revision`
   - Service name: `generatedirectorcallable`
   - Severity: `ERROR` or `WARNING`
   - Time range: Last 1 hour
3. Look for log entries with:
   - `[generateDirector]` prefix
   - Error messages about missing fields, version status, Gemini API, or Cloud Tasks
   - Stack traces showing where the error occurred

## Enhanced Logging

The function now includes detailed logging for:
- ✅ Field validation (which fields are present/missing)
- ✅ Field types (to catch type mismatches)
- ✅ Version status checks
- ✅ Gemini API availability
- ✅ Cloud Tasks creation

All logs are prefixed with `[generateDirector]` for easy filtering.

## Testing the Fix

After applying a fix:

1. **For Production:**
   - Redeploy functions: `cd apps/functions && npm run deploy`
   - Test the function from the frontend
   - Check Cloud Logging for any errors

2. **For Local Development:**
   - Restart the emulator: `cd apps/functions && npm run serve`
   - Test the function from the frontend
   - Check emulator logs

## Still Having Issues?

1. Run `npm run check-config` to verify configuration
2. Check Cloud Logging for detailed error messages
3. Verify all environment variables are set correctly
4. Ensure prompt files exist in `apps/functions/src/prompts/`
5. Check that the version exists and is in the correct status
