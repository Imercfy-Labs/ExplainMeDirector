# Test Plan + Definition of Done

## Definition of Done

- Generate director JSON via **Gemini** from concept text (or stub when API key not set)
- Draft saved to Firestore
- Validation errors/warnings show in UI (Ajv + quality validators)
- Approve locks version
- Render job runs and produces preview URL (stub or real MP4 in Storage)
- Web preview plays MP4 when URL is set
- Captions appear when VTT URL is set
- Export manifest downloads JSON (Director + metadata)
- Audit log records actions (generate, save-draft, approve, render-complete)
- Jobs subcollection shows job state (QUEUED → RUNNING → SUCCEEDED/FAILED)

## Tests

1. **Create package/version → generate → verify segments show**
   - POST `/api/explain-me/packages` with tenantId, subjectId, grade, lessonId, conceptId, language.
   - Open Director page for returned packageId and version 1.
   - Click "Generate with Gemini" (with GEMINI_API_KEY set) or "Generate Stub Draft".
   - Confirm segments appear in timeline and inspector.

2. **Edit subtitle text → save → verify persisted**
   - Edit a segment’s subtitle in the inspector, click Save Draft.
   - Reload page and confirm the edit is still there.

3. **Approve → verify edits disabled**
   - Click Approve. Confirm status is APPROVED and Save Draft / segment edits are disabled.

4. **Render → status RENDERING → PUBLISHED**
   - Click Render & Publish. Confirm status becomes RENDERING, then after stub delay PUBLISHED.
   - Confirm preview MP4 URL is set and video plays (or placeholder).

5. **Preview plays; mp4Url in Firestore**
   - After render complete, confirm version doc has previewMp4Url (and optionally captionsVttUrl).
   - Confirm ReelsPreview component shows the video.

6. **Export manifest**
   - Click "Export manifest". Confirm a JSON file downloads with packageId, version, directorJson, validation, preview URLs.

7. **Attempt edit after approve → blocked**
   - On an APPROVED version, confirm UI does not allow Save Draft / segment edits (canEdit false).

8. **Jobs visible (optional)**
   - After triggering render, GET `/api/explain-me/packages/:id/versions/1/jobs` returns at least one job with type RENDER and status SUCCEEDED.
