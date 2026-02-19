# Environment Variables Setup Guide

## Firebase Functions Environment Variables

The `.env` file has been created at `apps/functions/.env` with the following configuration:

### ✅ Already Configured

- **GEMINI_API_KEY**: Set from your API configuration
- **FIREBASE_PROJECT_ID**: `explainmedirector`
- **GOOGLE_APPLICATION_CREDENTIALS**: Points to service account JSON
- **Cloud Tasks queues**: All queue names configured
- **Stub render URLs**: Sample video URL configured

### 🔧 Optional Configuration

#### 1. Firebase Storage Bucket

If you want to use Firebase Storage for uploading preview files:

```bash
FIREBASE_STORAGE_BUCKET=your-bucket-name.appspot.com
```

Or leave empty to use the default project bucket.

#### 2. Custom Gemini Model

Change the model if needed:

```bash
GEMINI_MODEL=gemini-2.5-flash  # or gemini-1.5-pro, etc.
```

#### 3. Emulator Mode

When running locally with Firebase emulators:

```bash
FUNCTIONS_EMULATOR=true
```

### 📝 Environment Variables Reference

| Variable | Required | Description | Default |
|----------|----------|-------------|---------|
| `GEMINI_API_KEY` | Yes* | Google Gemini API key | - |
| `GOOGLE_API_KEY` | Yes* | Alternative to GEMINI_API_KEY | - |
| `GEMINI_MODEL` | No | Gemini model to use | `gemini-2.5-flash` |
| `FIREBASE_PROJECT_ID` | Yes | Firebase project ID | `explainmedirector` |
| `GOOGLE_APPLICATION_CREDENTIALS` | Yes** | Path to service account JSON | - |
| `FIREBASE_STORAGE_BUCKET` | No | Storage bucket name | Project default |
| `CLOUD_TASKS_LOCATION` | No | Cloud Tasks region | `us-central1` |
| `CLOUD_TASKS_QUEUE_*` | No | Queue names for each job type | See .env.example |
| `STUB_PREVIEW_MP4_URL` | No | Stub video URL for testing | Sample video |
| `FUNCTION_REGION` | No | Functions deployment region | `us-central1` |
| `FUNCTIONS_EMULATOR` | No | Enable emulator mode | `false` |

*Required for `generate-director` function  
**Required for production, optional for emulator

### 🚀 Using Environment Variables

#### Local Development (Emulator)

The `.env` file is automatically loaded when running:
```bash
cd apps/functions
npm run serve
```

#### Production Deployment

For production, set environment variables in Firebase Console:

1. Go to Firebase Console → Functions → Configuration
2. Add environment variables
3. Or use Firebase CLI:
```bash
firebase functions:config:set gemini.api_key="your-key"
```

### 🔒 Security Notes

1. **Never commit `.env` files** - They contain sensitive keys
2. **`.env` is in `.gitignore`** - Already configured
3. **Service Account JSON** - Keep secure, don't commit
4. **API Keys** - Rotate regularly

### ✅ Verification

To verify your environment variables are loaded:

```bash
cd apps/functions
node -e "require('dotenv').config(); console.log('GEMINI_API_KEY:', process.env.GEMINI_API_KEY ? 'Set' : 'Missing')"
```

### 🐛 Troubleshooting

**Functions can't find service account:**
- Check `GOOGLE_APPLICATION_CREDENTIALS` path is correct
- Path should be relative to `apps/functions/` directory
- Or use absolute path

**Gemini API errors:**
- Verify `GEMINI_API_KEY` is set correctly
- Check API key has proper permissions
- Ensure billing is enabled for Gemini API

**Cloud Tasks not working:**
- Verify queues exist in GCP Console
- Check IAM permissions for Functions service account
- Ensure `CLOUD_TASKS_LOCATION` matches queue location

---

**Your `.env` file is ready!** The emulator should pick up these values automatically.
