# Director Page UI Spec (Next.js)

## Route

`/admin/explainme/[packageId]/v/[version]/director`

## Layout

- **Header:** breadcrumb + status badges + actions (Save, Approve, Render)
- **3 columns:**
  1. **Timeline:** list of segments, click selects
  2. **Preview:** 9:16 video player + segment markers
  3. **Inspector:** edit selected segment fields

## Timeline

- Show: role, start/end, shot type icon, warnings badge

## Preview

- If previewMp4Url exists: HTML5 `<video>` with `<track>` for VTT
- Else show placeholder panel "No preview yet"

## Inspector controls

- role dropdown
- duration input
- shot type radio cards (FULL_TUTOR / HALF_TUTOR_VISUAL / FULL_VISUAL)
- camera preset dropdown
- transition in/out dropdown
- narration text + subtitle text
- visualPlan: backgroundType toggle + assetPrompt textarea
- overlays list add/edit

## Validation panel

- Show Ajv errors and quality warnings (grouped by segment if possible)

## UX rules

- Save Draft → PUT /draft
- Approve → POST /approve
- Render → POST /render and poll GET version every 2 seconds until status PUBLISHED
