# Troubleshooting: Generate Director Function

## Quick Debug Steps

1. **Check Browser Console** (F12 → Console tab)
   - Look for logs starting with `[callFirebaseFunction]` or `[handleGenerateDirector]`
   - Copy any red error messages

2. **Check Cloud Logging**
   - Go to: https://console.cloud.google.com/logs/query?project=explainmedirector
   - Filter: `resource.type="cloud_run_revision"` AND `resource.labels.service_name="generatedirectorcallable"`
   - Look for logs starting with `[generateDirector]` or `[verifyCallableAuth]`

3. **Common Error Messages and Fixes**

### "User must be authenticated"
- **Fix**: Enable Anonymous Authentication in Firebase Console
- Go to: https://console.firebase.google.com/project/explainmedirector/authentication/providers
- Click **Anonymous** → **Enable** → **Save**

### "Cloud Tasks queue does not exist"
- **Fix**: Create the queue in Cloud Tasks
- Go to: https://console.cloud.google.com/cloudtasks?project=explainmedirector
- Create queue: `generate-director-queue` in region `us-east4`

### "Gemini API not configured"
- **Fix**: Set `GEMINI_API_KEY` environment variable
- Go to: Firebase Console → Functions → Configuration → Environment Variables
- Add: `GEMINI_API_KEY` = your API key

### "Only DRAFT or NEEDS_REVIEW versions can generate director"
- **Fix**: The version status must be `DRAFT` or `NEEDS_REVIEW`
- Save a draft first, then try generating

### "Version not found"
- **Fix**: Create the version first by saving a draft
- Go to Director page → Click "Save Draft" → Then try "Generate with Gemini"

### "Failed to create Cloud Task"
- **Possible causes**:
  - Queue doesn't exist (see above)
  - Missing IAM permissions (Functions service account needs Cloud Tasks Enqueuer role)
  - Wrong queue name in environment variable

## Environment Variables Required

Set these in Firebase Console → Functions → Configuration:

- `GEMINI_API_KEY` - Required for director generation
- `CLOUD_TASKS_QUEUE_GENERATE_DIRECTOR` - Default: `generate-director-queue`
- `CLOUD_TASKS_LOCATION` - Default: `us-east4`
- `FIREBASE_PROJECT_ID` - Default: `explainmedirector`

## Testing the Function

1. Open browser console (F12)
2. Navigate to Director page
3. Fill in the generate form
4. Click "Generate with Gemini"
5. Watch console for logs:
   - `[callFirebaseFunction] Calling generateDirectorCallable...`
   - `[handleGenerateDirector] Response: { ok: true, jobId: "..." }`
6. If error occurs, check:
   - Browser console error message
   - Cloud Logging for `[generateDirector]` logs

## Next Steps

If you see a specific error message, check the "Common Error Messages" section above for the fix.
