# Cloud Tasks OIDC Authentication Fix

## Problem
Cloud Tasks was failing to invoke worker functions because it wasn't authenticating with Cloud Run services. All requests were being rejected with "The request was not authenticated" errors.

## Root Cause
Cloud Tasks needs OIDC (OpenID Connect) token authentication when calling Cloud Run services. The code was missing the `oidcToken` configuration in task creation.

## Solution Applied

### 1. Added OIDC Token Configuration
Updated `apps/functions/src/lib/cloud-tasks.ts` to include OIDC token authentication:

```typescript
const task = {
  httpRequest: {
    httpMethod: "POST" as const,
    url: handlerUrl,
    headers: {
      "Content-Type": "application/json",
    },
    body: Buffer.from(JSON.stringify(payload)).toString("base64"),
    oidcToken: {
      serviceAccountEmail: serviceAccountEmail,
      audience: handlerUrl,
    },
  },
};
```

### 2. Granted Service Account Token Creator Permission
The service account needs permission to generate OIDC tokens for itself:

```bash
gcloud iam service-accounts add-iam-policy-binding explainmedirector@appspot.gserviceaccount.com \
  --member="serviceAccount:explainmedirector@appspot.gserviceaccount.com" \
  --role="roles/iam.serviceAccountTokenCreator" \
  --project=explainmedirector
```

### 3. Deployed Updated Functions
All 13 functions have been redeployed with the OIDC authentication fix.

## Verification

### Check Cloud Logging
After testing, check logs to verify tasks are being invoked successfully:

```bash
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=generatedirectorworkerhandler" \
  --limit=20 \
  --project=explainmedirector \
  --format="table(timestamp,severity,textPayload)"
```

You should see:
- ✅ No more "request was not authenticated" errors
- ✅ Worker function logs showing successful invocation
- ✅ Job status progressing from QUEUED → PROCESSING → COMPLETED

### Test End-to-End Flow
1. Open Director page in admin web app
2. Fill in the form and click "Generate with Gemini"
3. Monitor job status - it should progress from QUEUED to PROCESSING to COMPLETED
4. Check Cloud Logging for successful task execution

## Files Changed
- `apps/functions/src/lib/cloud-tasks.ts` - Added OIDC token configuration

## Permissions Required
- ✅ `roles/cloudtasks.enqueuer` - For creating Cloud Tasks (already granted)
- ✅ `roles/run.invoker` - For invoking Cloud Run services (already granted)
- ✅ `roles/iam.serviceAccountTokenCreator` - For generating OIDC tokens (just granted)

## Next Steps
1. Test the director generation flow end-to-end
2. Monitor Cloud Logging for any remaining errors
3. Verify jobs complete successfully
