# Verify Cloud Run Renderer Deployment

This guide provides step-by-step instructions to verify that the Cloud Run renderer service is properly deployed and configured.

## Prerequisites

- Firebase Functions deployed
- Cloud Run renderer service deployed
- Access to Firebase Console
- Access to Cloud Run Console (optional, for detailed logs)

## Quick Verification

### 1. Check Configuration

Run the configuration verification script:

```bash
cd apps/functions
npm run verify:renderer-config
```

**Expected Output (Cloud Run Mode):**
```
✅ RENDERER_SERVICE_URL: https://your-service-url.run.app
📋 Configuration Mode: CLOUD RUN MODE
✅ Service is reachable
```

**Expected Output (Stub Mode):**
```
⚠️  RENDERER_SERVICE_URL: NOT SET
📋 Configuration Mode: STUB MODE
```

### 2. Check Health Endpoint

Run the health check script:

```bash
cd apps/functions
npm run verify:renderer-health
```

**Expected Output:**
```
✅ Health check passed!
   Response: { "status": "ok" }
✅ Cloud Run renderer service is healthy and responding correctly.
```

**Note:** The first request may take 10-30 seconds due to Cloud Run cold starts. The script includes retry logic to handle this.

## Manual Verification Steps

### Step 1: Verify Firebase Console Environment Variable

1. Open [Firebase Console](https://console.firebase.google.com/)
2. Select your project
3. Navigate to **Functions** → **Configuration** → **Environment Variables**
4. Verify `RENDERER_SERVICE_URL` is set to your Cloud Run service URL
   - Example: `https://explainme-renderer-xxxxx-uk.a.run.app`
5. If not set, add it:
   - Click **Add variable**
   - Name: `RENDERER_SERVICE_URL`
   - Value: Your Cloud Run service URL
   - Click **Save**
   - Redeploy functions: `npm run deploy` (in `apps/functions`)

### Step 2: Verify Render Worker Logs

When a render job runs, check the Firebase Functions logs to confirm Cloud Run is being called:

1. Open [Firebase Console](https://console.firebase.google.com/)
2. Navigate to **Functions** → **Logs**
3. Filter for function: `renderWorkerCallable` or `renderWorker`
4. Look for log messages indicating the mode:

**Cloud Run Mode (Expected):**
```
[Render Worker] Using Cloud Run mode - Service URL: https://...
[Render Worker] CLOUD RUN MODE: Calling renderer service at https://.../render
[Render Worker] CLOUD RUN MODE: Render completed successfully for job ...
```

**Stub Mode (If RENDERER_SERVICE_URL not set):**
```
[Render Worker] Using STUB mode - RENDERER_SERVICE_URL not set
[Render Worker] STUB MODE: Simulating render for job ...
[Render Worker] STUB MODE: Render simulation completed for job ...
```

### Step 3: Monitor Cloud Run Logs

To verify the Cloud Run service is receiving requests:

1. Open [Cloud Run Console](https://console.cloud.google.com/run)
2. Select your renderer service
3. Click **Logs** tab
4. Trigger a render job from your application
5. Look for incoming requests to `/render` endpoint

**Expected Logs:**
- POST requests to `/render`
- Processing logs from the renderer
- Successful responses (200 OK)

### Step 4: Verify Video Appears in Frontend

1. Navigate to your admin web application
2. Create or edit an ExplainMe package
3. Generate a director (if not already done)
4. Click **Render & Publish**
5. Wait for rendering to complete (check status updates)
6. Verify the video player appears with the rendered video

**Expected Behavior:**
- Status changes from "RENDERING" to "PUBLISHED"
- Video player appears automatically (within 2 seconds of completion)
- Video plays correctly

## Troubleshooting

### Issue: Health Check Times Out

**Symptoms:**
- `verify:renderer-health` script times out on all attempts
- Error: "Request timed out after 30000ms"

**Possible Causes:**
1. Cloud Run service is not deployed
2. Service URL is incorrect
3. Service is experiencing issues
4. Network/firewall blocking requests

**Solutions:**
1. Verify Cloud Run service exists and is deployed
2. Check the service URL in Firebase Console environment variables
3. Check Cloud Run logs for errors
4. Verify service has `/health` endpoint
5. Try accessing the health endpoint directly in a browser

### Issue: Render Worker Uses Stub Mode

**Symptoms:**
- Logs show: `[Render Worker] Using STUB mode`
- No actual video rendering occurs

**Possible Causes:**
1. `RENDERER_SERVICE_URL` not set in Firebase Console
2. Functions not redeployed after setting environment variable

**Solutions:**
1. Set `RENDERER_SERVICE_URL` in Firebase Console → Functions → Configuration
2. Redeploy functions: `cd apps/functions && npm run deploy`
3. Verify with: `npm run verify:renderer-config`

### Issue: Cloud Run Returns Errors

**Symptoms:**
- Logs show: `[Render Worker] CLOUD RUN ERROR: ...`
- Render jobs fail

**Possible Causes:**
1. Cloud Run service has bugs
2. Request payload format incorrect
3. Service timeout or resource limits

**Solutions:**
1. Check Cloud Run logs for detailed error messages
2. Verify request payload format matches expected schema
3. Check Cloud Run service configuration (timeout, memory, CPU)
4. Verify service has necessary permissions (Firebase Storage access, etc.)

### Issue: Video Doesn't Appear in Frontend

**Symptoms:**
- Render job completes successfully
- Video URL is set in Firestore
- Frontend doesn't show video

**Possible Causes:**
1. Frontend polling not working
2. Video URL not accessible
3. CORS issues

**Solutions:**
1. Check browser console for errors
2. Verify video URL is accessible (try opening in new tab)
3. Check Firestore data: `previewMp4Url` should be set
4. Verify frontend polling is active (check network tab)

## Verification Checklist

Use this checklist to ensure everything is configured correctly:

- [ ] `RENDERER_SERVICE_URL` set in Firebase Console environment variables
- [ ] Functions redeployed after setting environment variable
- [ ] `verify:renderer-config` shows "CLOUD RUN MODE"
- [ ] `verify:renderer-health` passes (may take retries due to cold start)
- [ ] Render worker logs show "CLOUD RUN MODE" messages
- [ ] Cloud Run logs show incoming `/render` requests
- [ ] Render jobs complete successfully
- [ ] Videos appear in frontend after rendering

## Scripts Reference

### `verify:renderer-config`

Checks if `RENDERER_SERVICE_URL` is configured and tests basic connectivity.

```bash
npm run verify:renderer-config
```

**Output:**
- Configuration mode (Stub vs Cloud Run)
- Service URL (if configured)
- Connectivity status

### `verify:renderer-health`

Performs a full health check of the Cloud Run service with retry logic for cold starts.

```bash
npm run verify:renderer-health
```

**Features:**
- 3 retry attempts
- 30 second timeout per attempt
- Exponential backoff between retries
- Handles Cloud Run cold starts (10-30 seconds)

## Additional Notes

- **Cold Starts:** Cloud Run services may take 10-30 seconds to start on first request after inactivity. The health check script handles this with retries.
- **Environment Variables:** Firebase Functions environment variables must be set in Firebase Console, not just in `.env` file (`.env` is for local development only).
- **Redeployment:** After setting environment variables in Firebase Console, functions must be redeployed for changes to take effect.
- **Stub Mode:** If `RENDERER_SERVICE_URL` is not set, the render worker falls back to stub mode (simulated rendering with 5-second delay).
