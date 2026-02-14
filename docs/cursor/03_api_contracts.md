# Nest.js API Contracts — ExplainMe Director

Base: `/api/explain-me`

## 1) Create package + version 1

**POST** `/packages`

Body:

```json
{
  "tenantId": "tenant_imercfy",
  "subjectId": "science",
  "grade": 4,
  "lessonId": "photosynthesis_01",
  "conceptId": "photosynthesis_intro",
  "language": "ta-en"
}
```

Response:

```json
{ "packageId": "pkg_xxx", "version": 1, "status": "DRAFT" }
```

---

## 2) Get version details (for director page)

**GET** `/packages/:packageId/versions/:version`

Response:

```json
{
  "packageId": "pkg_xxx",
  "version": 1,
  "status": "NEEDS_REVIEW",
  "directorJson": {},
  "validation": { "ajvErrors": [], "qualityIssues": [] },
  "previewMp4Url": null,
  "captionsVttUrl": null,
  "draftManifestUrl": null,
  "publishedManifestUrl": null
}
```

---

## 3) Save draft director JSON

**PUT** `/packages/:packageId/versions/:version/draft`

Body: `{ "directorJson": { ...strict director json... } }`

Response:

```json
{
  "ok": true,
  "status": "NEEDS_REVIEW",
  "validation": { "ajvErrors": [], "qualityIssues": [] }
}
```

---

## 4) Approve version (lock)

**POST** `/packages/:packageId/versions/:version/approve`

Body: `{ "approvedBy": "user_123" }`

Response: `{ "ok": true, "status": "APPROVED" }`

---

## 5) Trigger render

**POST** `/packages/:packageId/versions/:version/render`

Body: `{ "profile": "draft_low" }` — draft_low | publish_high

Response: `{ "ok": true, "status": "RENDERING", "jobId": "bullmq_job_id" }`

---

## 6) Signed upload URLs (renderer uploads MP4/VTT/thumbnail)

**POST** `/uploads/sign`

Body:

```json
{
  "packageId": "pkg_xxx",
  "version": 1,
  "files": [
    { "kind": "RENDER_MP4", "fileName": "final.mp4", "contentType": "video/mp4", "contentLength": 123 },
    { "kind": "CAPTIONS_VTT", "fileName": "final.vtt", "contentType": "text/vtt", "contentLength": 123 }
  ]
}
```

Response:

```json
{
  "uploads": [
    { "kind": "RENDER_MP4", "putUrl": "...", "publicCdnUrl": "..." }
  ]
}
```

---

## 7) Render complete callback

**POST** `/packages/:packageId/versions/:version/render-complete`

Body:

```json
{
  "render": {
    "mp4Url": "...",
    "durationMs": 32000,
    "resolution": "1280x720",
    "fps": 30,
    "videoCodec": "h264",
    "audioCodec": "aac"
  },
  "captions": { "vttUrl": "..." },
  "thumbnailUrl": "..."
}
```

Response: `{ "ok": true, "status": "PUBLISHED", "publishedManifestUrl": "..." }`

---

## 8) Stub generation (1-day)

**POST** `/packages/:packageId/versions/:version/generate-stub`

Response: `{ "ok": true, "status": "NEEDS_REVIEW", "directorJson": {} }`
