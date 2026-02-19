# Cloud Tasks Queue Setup Guide

This guide explains how to create and configure Cloud Tasks queues required for the ExplainMe Director application.

## Prerequisites

### Required IAM Permissions

You need the following IAM roles to create queues:
- `roles/cloudtasks.admin` (to create and manage queues)
- `roles/iam.serviceAccountUser` (to grant permissions to service accounts)

### Service Account Permissions

After creating queues, ensure the Functions service account has the `roles/cloudtasks.enqueuer` role:
- Service account: `{PROJECT_ID}@appspot.gserviceaccount.com`
- Role: `Cloud Tasks Enqueuer`

## Required Queues

The following queues must be created in the `us-east4` region:

1. `generate-director-queue` - For director generation tasks
2. `generate-tts-queue` - For text-to-speech generation tasks
3. `generate-image-queue` - For image generation tasks
4. `regenerate-segment-queue` - For segment regeneration tasks
5. `render-queue` - For video rendering tasks

## Method 1: Using Google Cloud Console (UI)

### Step 1: Navigate to Cloud Tasks

1. Go to [Google Cloud Console - Cloud Tasks](https://console.cloud.google.com/cloudtasks?project=explainmedirector)
2. Select your project: `explainmedirector`
3. Click **"Create Queue"**

### Step 2: Configure Queue Settings

For each queue, configure as follows:

1. **Queue name**: Enter the queue name (e.g., `generate-director-queue`)
2. **Location**: Select `us-east4` (this is critical - must match function region)
3. **Task timeout**: Default (30 minutes) or adjust as needed
4. **Retry configuration**: 
   - Max attempts: 3 (default)
   - Max retry duration: 1 hour (default)
5. **Rate limits**: Leave defaults unless you need specific throttling
6. Click **"Create"**

### Step 3: Repeat for All Queues

Repeat Step 2 for each of the 5 required queues:
- `generate-director-queue`
- `generate-tts-queue`
- `generate-image-queue`
- `regenerate-segment-queue`
- `render-queue`

### Step 4: Grant Permissions

After creating all queues, grant the Functions service account permission to enqueue tasks:

1. Go to [IAM & Admin - IAM](https://console.cloud.google.com/iam-admin/iam?project=explainmedirector)
2. Find the service account: `explainmedirector@appspot.gserviceaccount.com`
3. Click **"Edit"** (pencil icon)
4. Click **"Add Another Role"**
5. Select role: `Cloud Tasks Enqueuer` (`roles/cloudtasks.enqueuer`)
6. Click **"Save"**

## Method 2: Using gcloud CLI

### Prerequisites

1. Install [gcloud CLI](https://cloud.google.com/sdk/docs/install)
2. Authenticate: `gcloud auth login`
3. Set project: `gcloud config set project explainmedirector`

### Create All Queues

Run the following commands to create all required queues:

```bash
# Set variables
PROJECT_ID=explainmedirector
LOCATION=us-east4

# Create generate-director-queue
gcloud tasks queues create generate-director-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID

# Create generate-tts-queue
gcloud tasks queues create generate-tts-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID

# Create generate-image-queue
gcloud tasks queues create generate-image-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID

# Create regenerate-segment-queue
gcloud tasks queues create regenerate-segment-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID

# Create render-queue
gcloud tasks queues create render-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID
```

### Grant Permissions

Grant the Functions service account permission to enqueue tasks:

```bash
PROJECT_ID=explainmedirector
SERVICE_ACCOUNT="${PROJECT_ID}@appspot.gserviceaccount.com"

gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member="serviceAccount:${SERVICE_ACCOUNT}" \
  --role="roles/cloudtasks.enqueuer"
```

## Verification

### Verify Queues Exist

Check that all queues are created:

```bash
PROJECT_ID=explainmedirector
LOCATION=us-east4

# List all queues in the region
gcloud tasks queues list --location=$LOCATION --project=$PROJECT_ID

# Verify a specific queue
gcloud tasks queues describe generate-director-queue \
  --location=$LOCATION \
  --project=$PROJECT_ID
```

Expected output should show all 5 queues listed.

### Verify Service Account Permissions

Check that the Functions service account has the correct role:

```bash
PROJECT_ID=explainmedirector
SERVICE_ACCOUNT="${PROJECT_ID}@appspot.gserviceaccount.com"

gcloud projects get-iam-policy $PROJECT_ID \
  --flatten="bindings[].members" \
  --filter="bindings.members:serviceAccount:${SERVICE_ACCOUNT}" \
  --format="table(bindings.role)"
```

You should see `roles/cloudtasks.enqueuer` in the output.

### Test Queue Creation

After setup, test by calling the `generateDirectorCallable` function. If queues are correctly configured, the function should successfully create Cloud Tasks without errors.

## Troubleshooting

### Error: "Queue does not exist"

**Symptoms:**
- Error: `Cloud Tasks queue "generate-director-queue" does not exist`
- Status: `failed-precondition` (400)

**Fix:**
1. Verify the queue exists: `gcloud tasks queues describe generate-director-queue --location=us-east4 --project=explainmedirector`
2. Ensure the queue is in the correct region (`us-east4`)
3. Check that `CLOUD_TASKS_LOCATION=us-east4` is set in your environment variables

### Error: "Permission denied"

**Symptoms:**
- Error: `Cloud Tasks permission error: Permission denied`
- Status: `permission-denied` (403)

**Fix:**
1. Grant the Functions service account the `roles/cloudtasks.enqueuer` role (see Step 4 in Method 1)
2. Wait a few minutes for IAM changes to propagate
3. Redeploy functions if needed: `cd apps/functions && npm run deploy`

### Queue Created in Wrong Region

**Symptoms:**
- Queue exists but function still fails
- Error mentions region mismatch

**Fix:**
1. Delete the queue in the wrong region
2. Create the queue in `us-east4` region
3. Verify: `gcloud tasks queues describe QUEUE_NAME --location=us-east4 --project=explainmedirector`

### Region Mismatch

**Important:** The queue region (`us-east4`) must match:
- `CLOUD_TASKS_LOCATION` environment variable
- The region where your Cloud Functions are deployed

If your functions are deployed in a different region, you may need to:
1. Update `CLOUD_TASKS_LOCATION` in `.env` and `.env.example`
2. Create queues in that region instead
3. Update this guide accordingly

## Additional Resources

- [Cloud Tasks Documentation](https://cloud.google.com/tasks/docs)
- [Cloud Tasks IAM Roles](https://cloud.google.com/tasks/docs/access-control)
- [gcloud tasks queues Reference](https://cloud.google.com/sdk/gcloud/reference/tasks/queues)

## Quick Reference

**Required Configuration:**
- Region: `us-east4`
- Queues: 5 total (see list above)
- Service Account Role: `roles/cloudtasks.enqueuer`
- Environment Variable: `CLOUD_TASKS_LOCATION=us-east4`

**Console Link:**
- Create Queue: https://console.cloud.google.com/cloudtasks/queue/add?project=explainmedirector&location=us-east4
- List Queues: https://console.cloud.google.com/cloudtasks?project=explainmedirector
