# API Endpoints - Using Google Gemini

Base: `/explain-me`

## 1) POST /packages/:packageId/versions/:version/generate-director
Body:
```json
{
  "subject": "Science",
  "grade": 4,
  "lessonTitle": "Photosynthesis",
  "conceptTitle": "Intro",
  "language": "ta-en",
  "targetDurationSec": 32,
  "conceptText": "..."
}
```
Behavior:
- creates job `DIRECTOR_GENERATE` in Firestore
- calls **Google Gemini API** to produce strict Director JSON
- validates via Ajv + quality validators
- saves directorJson and validation
- updates version status `NEEDS_REVIEW`
Return: `{ ok:true, status, directorJson, validation }`

## 2) POST /packages/:packageId/versions/:version/regenerate-segment
Body:
```json
{
  "segmentId": "seg_002",
  "instruction": "replace visuals with more kid-friendly images"
}
```
Behavior:
- creates job `SEGMENT_REGENERATE` in Firestore
- regenerates only that segment using **Gemini**
- merges into directorJson
- validates
- updates version status `NEEDS_REVIEW`
Return: `{ ok:true, segment }`

## 3) POST /packages/:packageId/versions/:version/generate-tts
Body:
```json
{
  "segmentId": "seg_002",
  "voice": "en-US-Standard-A" // optional
}
```
Behavior:
- creates job `TTS_GENERATE` in Firestore
- generates TTS audio for segment narrationText (stub implementation)
- returns audio URL
Return: `{ ok:true, audioUrl, segmentId }`

## 4) POST /packages/:packageId/versions/:version/generate-image
Body:
```json
{
  "segmentId": "seg_002",
  "prompt": "Educational illustration of photosynthesis" // optional
}
```
Behavior:
- creates job `IMAGE_GENERATE` in Firestore
- generates image for segment (stub implementation)
- returns image URL
Return: `{ ok:true, imageUrl, segmentId, prompt }`

## 5) POST /packages/:packageId/versions/:version/approve
Body:
```json
{
  "approvedBy": "user@example.com"
}
```
Behavior:
- rejects if ajvErrors present
- sets status `APPROVED`, `approvedBy`, `approvedAt`
Return: `{ ok:true }`

## 6) POST /packages/:packageId/versions/:version/render
Body:
```json
{
  "profile": "draft_low" // or "publish_high"
}
```
Behavior:
- requires `APPROVED` status
- creates job `RENDER` in Firestore
- queues BullMQ job to renderer worker
- sets version status `RENDERING`
Return: `{ ok:true, status, jobId }`

## 7) POST /packages/:packageId/versions/:version/render-complete (called by renderer)
Body:
```json
{
  "render": {
    "mp4Url": "https://storage.googleapis.com/.../preview.mp4",
    "durationMs": 32000,
    "resolution": "1920x1080",
    "fps": 30,
    "videoCodec": "h264",
    "audioCodec": "aac"
  },
  "captions": {
    "vttUrl": "https://storage.googleapis.com/.../captions.vtt"
  },
  "thumbnailUrl": "https://storage.googleapis.com/.../thumb.jpg"
}
```
Behavior:
- writes preview URLs into version document
- sets status `PUBLISHED`
Return: `{ ok:true, status, publishedManifestUrl }`

## 8) GET /packages/:packageId/versions/:version/jobs
Behavior:
- returns all jobs for this version
Return: `{ jobs: [{ jobId, type, status, createdAt, ... }] }`

## 9) GET /packages/:packageId/versions/:version/export
Behavior:
- returns directorJson + metadata for export
Return: `{ packageId, version, directorJson, ... }`

## Security
- all endpoints require Firebase Auth token
- only creators/admin allowed
