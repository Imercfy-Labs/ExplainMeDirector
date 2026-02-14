# Firebase Firestore Schema — ExplainMe Director Module

## Collections

### 1) explainme_packages

Represents a concept/lesson container.

- **Document ID:** `packageId` (e.g. `pkg_` + nanoid)
- **Fields:**
  - tenantId (string)
  - subjectId (string)
  - grade (number)
  - lessonId (string)
  - conceptId (string)
  - language (string)
  - createdBy (string)
  - createdAt (timestamp)
  - updatedAt (timestamp)

**Queries:** Get by document ID (packageId).

---

### 2) explainme_versions (subcollection)

Each package has versions. Store as subcollection: `explainme_packages/{packageId}/versions/{version}`.

- **Document ID:** version number as string (e.g. `"1"`, `"2"`)
- **Fields:**
  - packageId (string) — denormalized for convenience
  - version (number)
  - status (enum): DRAFT | NEEDS_REVIEW | APPROVED | RENDERING | PUBLISHED | FAILED
  - directorJson (map/object) — strict Director JSON
  - directorJsonHash (string, optional)
  - draftManifestUrl (string | null)
  - publishedManifestUrl (string | null)
  - previewMp4Url (string | null)
  - captionsVttUrl (string | null)
  - thumbnailUrl (string | null)
  - renderMeta (map): durationMs, resolution, fps, videoCodec, audioCodec, bitrateKbps
  - validation (map): ajvErrors (array), qualityIssues (array)
  - approvedBy (string | null)
  - approvedAt (timestamp | null)
  - createdAt (timestamp)
  - updatedAt (timestamp)
  - auditLog (array of maps): at, by, action, details

**Queries:** Get version by path `explainme_packages/{packageId}/versions/{version}`. List versions by listing subcollection.

**Rules:**

- DRAFT/NEEDS_REVIEW versions editable
- APPROVED locks content edits; new changes create version+1
- Render job only allowed if APPROVED
- PUBLISHED immutable

---

### 3) explainme_jobs (optional)

Can be skipped for v1; rely on BullMQ job state. If included: top-level collection with jobId, packageId, version, type, status, progressPct, logs[], createdAt, updatedAt.

## Environment

- `GOOGLE_APPLICATION_CREDENTIALS` — path to Firebase service account JSON
- Or `FIREBASE_PROJECT_ID` + key for Admin SDK
- `FIRESTORE_EMULATOR_HOST` — optional, for local emulator
