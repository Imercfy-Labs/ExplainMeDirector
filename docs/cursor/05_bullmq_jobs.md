# BullMQ Setup (1-Day)

## Redis

Use REDIS_HOST, REDIS_PORT, REDIS_PASSWORD.

## Queues

### explainme.render

- **Payload:** `{ packageId, version, profile }`
- **jobId:** `${packageId}:${version}:render:${profile}`
- **Options:** attempts 3, backoff exponential 30s, timeout 10 minutes

## Stub Render Worker (v1)

Instead of real rendering:

1. Wait 5 seconds
2. Set previewMp4Url to static test MP4 (or STUB_PREVIEW_MP4_URL)
3. Set captionsVttUrl to static (STUB_CAPTIONS_VTT_URL)
4. Update version status to PUBLISHED

This allows end-to-end testing in one day.

## Later (v2)

Replace stub with Windows Unreal renderer: worker downloads manifest, renders MP4, uploads via signed URLs, calls render-complete.
