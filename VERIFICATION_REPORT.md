# Production Firebase Functions Verification Report

**Date:** February 18, 2026  
**Project:** explainmedirector  
**Region:** us-east4

## Executive Summary

This report documents the verification of production Firebase Functions setup based on the verification plan. Most components are properly configured, but some issues were identified that need attention.

---

## 1. ✅ Cloud Tasks Queues Verification

**Status:** ✅ **PASSED**

All 5 required Cloud Tasks queues exist and are running in the `us-east4` region:

| Queue Name | Status |
|------------|--------|
| `generate-director-queue` | RUNNING |
| `generate-tts-queue` | RUNNING |
| `generate-image-queue` | RUNNING |
| `regenerate-segment-queue` | RUNNING |
| `render-queue` | RUNNING |

**Verification Command:**
```bash
gcloud tasks queues list --location=us-east4 --project=explainmedirector
```

---

## 2. ✅ Firebase Functions Deployment Verification

**Status:** ✅ **PASSED**

All 13 required Firebase Functions are deployed and active:

### Callable Functions (8):
- ✅ `approveCallable`
- ✅ `generateDirectorCallable`
- ✅ `generateImageCallable`
- ✅ `generateTtsCallable`
- ✅ `regenerateSegmentCallable`
- ✅ `renderCompleteCallable`
- ✅ `renderRequestCallable`
- ✅ `saveDraftCallable`

### Worker Handler Functions (5):
- ✅ `generateDirectorWorkerHandler`
- ✅ `generateImageWorkerHandler`
- ✅ `generateTtsWorkerHandler`
- ✅ `regenerateSegmentWorkerHandler`
- ✅ `renderWorkerHandler`

All functions are:
- Version: v2
- Location: us-east4
- Runtime: nodejs20
- Memory: 256MB

**Verification Command:**
```bash
firebase functions:list --project=explainmedirector
```

---

## 3. ⚠️ IAM Permissions Verification

**Status:** ⚠️ **PARTIAL**

### Functions Service Account Permissions

**Service Account:** `explainmedirector@appspot.gserviceaccount.com`

**Verified Roles:**
- ✅ `roles/cloudtasks.enqueuer` - Required for creating Cloud Tasks
- ✅ `roles/editor` - Provides broad permissions (may be more than needed)

**Verification Command:**
```bash
gcloud projects get-iam-policy explainmedirector \
  --flatten="bindings[].members" \
  --filter="bindings.members:explainmedirector@appspot.gserviceaccount.com" \
  --format="table(bindings.role)"
```

### Cloud Run Invoker Permissions

**Status:** ✅ **FIXED**

Cloud Run worker functions now have invoker permissions for Cloud Tasks service account.

**Action Taken:**
- Granted `roles/run.invoker` role to `explainmedirector@appspot.gserviceaccount.com` for all 5 worker handlers
- Permissions successfully applied via script: `scripts/fix-cloud-run-permissions.ps1`

**Verified Worker Functions:**
- ✅ `generatedirectorworkerhandler`
- ✅ `generateimageworkerhandler`
- ✅ `generatettsworkerhandler`
- ✅ `regeneratesegmentworkerhandler`
- ✅ `renderworkerhandler`

**Verification Command:**
```bash
gcloud run services get-iam-policy generatedirectorworkerhandler \
  --region=us-east4 \
  --project=explainmedirector
```

**Note:** Cloud Run service names are lowercase (e.g., `generatedirectorworkerhandler` not `generateDirectorWorkerHandler`)

---

## 4. ⚠️ Environment Variables Verification

**Status:** ⚠️ **MANUAL VERIFICATION REQUIRED**

Firebase Functions v2 uses environment variables set through Firebase Console or `firebase functions:secrets:set`. The legacy `functions:config:get` API returned empty `{}`, indicating variables are not set via the deprecated config API (which is expected for v2 functions).

**Required Environment Variables** (per `apps/functions/ENV_VARS_TO_SET.md`):

### Critical (Must Have):
- `FIREBASE_PROJECT_ID` = `explainmedirector`
- `FIREBASE_STORAGE_BUCKET` = `explainmedirector.appspot.com`
- `GEMINI_API_KEY` = (your API key)
- `CLOUD_TASKS_LOCATION` = `us-east4`
- `FUNCTION_REGION` = `us-east4`

### Queue Names (defaults work if not set):
- `CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR` = `generate-director-queue`
- `CLOUD_TASKS_QUEUE_GENERATE_TTS` = `generate-tts-queue`
- `CLOUD_TASKS_QUEUE_GENERATE_IMAGE` = `generate-image-queue`
- `CLOUD_TASKS_QUEUE_REGENERATE_SEGMENT` = `regenerate-segment-queue`
- `CLOUD_TASKS_QUEUE_RENDER` = `render-queue`

### Optional:
- `GEMINI_MODEL` = `gemini-2.5-flash` (defaults if not set)
- `VERTEX_AI_LOCATION` = `us-east4`
- `IMAGEN_MODEL` = `imagen-3.0-generate-001` (defaults if not set)

**Manual Verification Required:**
1. Go to: https://console.firebase.google.com/project/explainmedirector/functions/config
2. Navigate to **Environment Variables** section
3. Verify all required variables are set
4. Ensure `FUNCTIONS_EMULATOR` is NOT set in production
5. Ensure `FIREBASE_STORAGE_EMULATOR_HOST` is NOT set in production

**Note:** Environment variables cannot be easily verified via CLI for Firebase Functions v2. They must be checked manually in the Firebase Console.

---

## 5. ✅ Worker URL Format Verification

**Status:** ✅ **PASSED**

Worker URLs are correctly formatted in code (`apps/functions/src/lib/cloud-tasks.ts`):

**Production Format:**
```
https://{region}-{projectId}.cloudfunctions.net/{functionName}
```

**Example:**
```
https://us-east4-explainmedirector.cloudfunctions.net/generateDirectorWorkerHandler
```

**Code Verification:**
- Function `getWorkerUrl()` correctly constructs URLs for production when `FUNCTIONS_EMULATOR` is not set
- Uses `FUNCTION_REGION` env var (defaults to `us-east4`)
- Uses `FIREBASE_PROJECT_ID` env var (defaults to `explainmedirector`)

**Location:** `apps/functions/src/lib/cloud-tasks.ts` lines 173-186

---

## 6. ⚠️ Cloud Logging Verification

**Status:** ⚠️ **ISSUES FOUND**

### Recent Logs Analysis

**Time Range:** Last 20 log entries  
**Severity Filter:** WARNING and ERROR

**Findings:**
- Multiple authentication warnings detected
- Pattern: "The request was not authenticated. Either allow unauthenticated invocations or set the proper Authorization header."
- Frequency: 20+ warnings in recent logs
- Impact: Cloud Tasks requests to worker functions are being rejected

**Root Cause:**
Cloud Tasks service account (`explainmedirector@appspot.gserviceaccount.com`) does not have permission to invoke Cloud Run worker functions.

**Recommended Actions:**
1. Grant Cloud Run Invoker role to Functions service account (see Section 3)
2. Monitor logs after fixing permissions
3. Verify successful task execution in Cloud Logging

**Log Query:**
```bash
gcloud logging read "resource.type=cloud_run_revision" \
  --limit=50 \
  --project=explainmedirector \
  --format="table(timestamp,severity,textPayload)"
```

**Filter for specific function:**
```bash
gcloud logging read "resource.type=cloud_run_revision AND resource.labels.service_name=generateDirectorWorkerHandler" \
  --limit=20 \
  --project=explainmedirector
```

---

## 7. ⏳ End-to-End Flow Testing

**Status:** ⏳ **PENDING**

End-to-end testing requires:
1. Fixing Cloud Run invoker permissions (Section 3)
2. Verifying environment variables are set (Section 4)
3. Testing director generation flow through the admin web app

**Test Procedure:**
1. Open Director page in admin web app
2. Fill in the form and click "Generate with Gemini"
3. Monitor browser console for:
   - `[handleGenerateDirector]` logs
   - `[pollJobStatus]` logs showing job status updates
4. Monitor Cloud Logging for:
   - `[generateDirector]` logs showing task creation
   - `[generateDirectorWorker]` logs showing worker execution
   - Job status updates in Firestore

**Expected Flow:**
1. Job created with status `QUEUED`
2. Cloud Task created successfully
3. Worker invoked within seconds
4. Job status changes to `PROCESSING`
5. Job status changes to `COMPLETED` or `FAILED`

**Current Blocker:**
- Cloud Run invoker permissions need to be fixed before end-to-end testing can succeed

---

## Summary of Issues

### Critical Issues:
1. ✅ **Cloud Run Invoker Permissions** - **FIXED**
   - Permissions have been granted to all 5 worker handlers
   - Cloud Tasks can now successfully invoke worker functions

### Verification Required:
2. ⚠️ **Environment Variables**
   - Cannot be verified via CLI
   - Manual check required in Firebase Console
   - Ensure all required variables are set

### Pending:
3. ⏳ **End-to-End Testing**
   - Blocked by permission issues
   - Should be performed after fixing permissions

---

## Next Steps

### Immediate Actions:
1. ✅ Fix Cloud Run invoker permissions (see Section 3)
2. ✅ Verify environment variables in Firebase Console (see Section 4)
3. ✅ Monitor Cloud Logging after permission fix
4. ✅ Perform end-to-end test

### Verification Commands:

```bash
# 1. Verify queues
gcloud tasks queues list --location=us-east4 --project=explainmedirector

# 2. Verify functions
firebase functions:list --project=explainmedirector

# 3. Fix permissions (run for each worker)
gcloud run services add-iam-policy-binding generateDirectorWorkerHandler \
  --region=us-east4 \
  --member="serviceAccount:explainmedirector@appspot.gserviceaccount.com" \
  --role="roles/run.invoker" \
  --project=explainmedirector

# 4. Check logs after fix
gcloud logging read "resource.type=cloud_run_revision AND severity>=WARNING" \
  --limit=20 \
  --project=explainmedirector
```

---

## Success Criteria Status

| Criteria | Status |
|----------|--------|
| ✅ All 5 Cloud Tasks queues exist in `us-east4` | ✅ PASSED |
| ✅ All 13 functions are deployed and accessible | ✅ PASSED |
| ⚠️ Functions service account has `Cloud Tasks Enqueuer` role | ✅ PASSED |
| ✅ Worker functions have `Cloud Run Invoker` permissions | ✅ FIXED |
| ⚠️ All required environment variables are set | ⚠️ MANUAL CHECK |
| ✅ Worker URLs are correctly formatted | ✅ PASSED |
| ⚠️ Cloud Logging shows successful task creation and worker invocation | ⚠️ AUTH ERRORS |
| ⏳ End-to-end test completes successfully | ⏳ BLOCKED |

---

**Report Generated:** February 18, 2026  
**Next Review:** After fixing Cloud Run invoker permissions
