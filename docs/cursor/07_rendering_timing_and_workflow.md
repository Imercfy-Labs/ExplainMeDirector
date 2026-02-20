# Rendering Timing and Workflow

## Current Implementation

### Stub Render Mode (Current)

- **Render Time**: ~5 seconds (`STUB_DELAY_MS = 5000` in `apps/api/src/modules/explainme/bull/render.worker.ts`)
- **Total Time to View**: ~5-7 seconds (including polling overhead)
- The stub worker simulates rendering by waiting 5 seconds, then sets a sample video URL

### Frontend Polling Mechanism

- **Poll Interval**: Every 2 seconds (`POLL_INTERVAL_MS = 2000` in `apps/admin-web/app/admin/explainme/[packageId]/v/[version]/director/page.tsx`)
- **Maximum Polling Duration**: 60 seconds (30 attempts × 2 seconds)
- **Automatic Detection**: Frontend automatically detects when status changes from `RENDERING` to `PUBLISHED`
- **No Manual Refresh Needed**: Video appears automatically when ready

## Real FFmpeg Rendering Time (When Implemented)

### Per-Segment Processing

Based on `tools/explainme-renderer/src/ffmpegSegment.ts`:

- **Segment Rendering**: ~5-15 seconds per segment (depends on duration and effects)
  - Image scaling/cropping: ~1-2 seconds
  - Ken Burns zoom effect: ~2-5 seconds
  - Subtitle burning: ~1-2 seconds
  - Video encoding: ~3-8 seconds
- **Video Concatenation**: ~2-5 seconds (from `tools/explainme-renderer/src/concat.ts`)
- **Thumbnail Generation**: ~1-2 seconds (from `tools/explainme-renderer/src/thumbnail.ts`)

### Estimated Total Times

- **Small Video (1-2 segments, ~10-20 seconds)**: 10-30 seconds
- **Medium Video (3-5 segments, ~30-60 seconds)**: 30-90 seconds  
- **Large Video (6+ segments, 60+ seconds)**: 1-3 minutes or more

### Factors Affecting Rendering Time

1. **Number of Segments**: More segments = longer total time
2. **Segment Duration**: Longer segments take more time to encode
3. **Video Effects**: Ken Burns zoom, fades, overlays add processing time
4. **Hardware Performance**: CPU speed, available cores, disk I/O
5. **FFmpeg Settings**: Encoding quality, codec selection
6. **Network Upload** (if using cloud storage): Additional time for upload

## Rendering Workflow

```mermaid
sequenceDiagram
    participant User
    participant Frontend
    participant API
    participant Worker
    participant Firestore

    User->>Frontend: Click "Render & Publish"
    Frontend->>API: POST /api/explain-me/packages/:id/versions/:v/render
    API->>Firestore: Update status to "RENDERING"
    API->>Worker: Queue render job
    Worker->>Worker: Process render (5s stub / variable real)
    Worker->>Firestore: Update status to "PUBLISHED"<br/>Set previewMp4Url
    Frontend->>API: Poll job status (every 2s)
    API->>Frontend: Job status: "SUCCEEDED"
    Frontend->>API: Fetch version data
    API->>Frontend: Status: "PUBLISHED", previewMp4Url set
    Frontend->>User: Display video automatically
```

## When Video Becomes Viewable

The video becomes viewable when:

1. **Render Job Completes**: Job status changes to `SUCCEEDED`
2. **Version Status Updates**: Status changes from `RENDERING` to `PUBLISHED`
3. **Video URL Set**: `previewMp4Url` is populated in Firestore
4. **Frontend Detects Change**: Polling detects status change (within 2 seconds)
5. **UI Updates**: `ReelsPreview` component switches from "Rendering..." to video player

## Current Status Display

- **During Rendering**: Shows "Rendering..." message with animated pulse
- **After Completion**: Automatically switches to video player with controls
- **Timeout Handling**: If job takes >60 seconds, shows timeout message (but job may still complete)

## Recommendations

1. **For Development**: Current 5-second stub is sufficient for testing UI flow
2. **For Production**: Implement real FFmpeg rendering with progress updates
3. **Consider**: Adding progress percentage display during rendering
4. **Optimization**: Parallel segment rendering could reduce total time for multi-segment videos
