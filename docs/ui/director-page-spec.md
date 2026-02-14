# ExplainMe Director Page (Web Admin) — UI/UX Spec v1

## Goal

Build the ExplainMe Director page in the admin web that allows a content creator to:

- view segments (timeline)
- preview the reels-style explainer (vertical 9:16)
- edit the selected segment in an inspector (shot type, camera, script, visuals, overlays)
- see validation issues/warnings
- Save Draft, Approve, Render & Publish
- export manifest, view job logs

This page must visually match the reference screenshot "Director Page Design.png".

---

## Route

`/admin/explainme/[packageId]/v/[version]/director`

---

## Layout (Desktop)

### Grid

- Page uses dark theme.
- Sticky Header at top.
- Sticky Bottom Status Bar at bottom.
- Main body is 3-column layout with consistent vertical height.

### Column widths

- Left "Segments" panel: **340px**
- Center "Preview" panel: **520px** (phone preview centered inside)
- Right "Inspector" panel: **420px**
- Horizontal gap between panels: **16px**
- Page padding: **16px** outer.

### Panel style

- Panel background: dark elevated surface.
- Panel border: 1px subtle.
- Panel radius: **12px**
- Panel padding: **12px**
- Panel header row inside: **height 44px**, with title and actions.

---

## Sticky Header (Top Bar)

Height: 56px. Full width. Slight gradient.

- **Left:** Product icon + Title "ExplainMe Director"; Breadcrumb "Grade 4 > Science > L-03 > Photosynthesis" (smaller, muted)
- **Center/Right:** Package/Version dropdown "pkg_9c2f3d1e v3"; Buttons (right aligned): Save Draft (primary), Approve (secondary), Render & Publish (primary, icon); User avatar icon

---

## Main Body — Left Panel: Segments

### Top row controls

- Back button (arrow + "Back"); Buttons: Generate, Reorder, Auto-fix timing

### Segments list

Vertical list of segment cards. Each segment row:

- Left: index (1, 2, 3…)
- Main title: Role (HOOK/EXPLAIN/EXAMPLE/RECAP) with role badge
- Right: time range "0–3s", "3–11s"
- Second row: shot badge (FULL/HALF/VISUAL), warnings badge if any ("1 warning")
- Optional micro text: "Shot rules set … warnings" (muted)

**States:** Hover: lighter background; Selected: highlight border + background; Warning segments show yellow badge.

**Interaction:** Clicking a segment selects it and updates Inspector contents and Preview seeks to segment start.

---

## Main Body — Center Panel: Preview (Phone frame)

### Phone preview frame

- Centered in panel.
- Phone bezel dark, rounded: **28px**
- Inner aspect: 9:16, typical width ~360px, height ~640px (scale to fit)
- Top overlay: "PTL AI" text (left) + small icon (right)

### Video preview area

- For v1: use `<video>` if previewMp4Url exists, else placeholder poster image.

### Subtitles overlay

- Big bold yellow captions with dark shadow.
- Center-bottom aligned, above player controls.
- Use 2 lines max, line-height tight.

### Player controls (below video inside phone)

- Seek bar with chapter ticks (colored)
- Play/pause, skip, volume icons; Speed label ("1.0x"); time text ("7.0s")

### Chapters (below phone)

Pill tabs: Hook / Main idea / Example / Recap — selected tab highlighted.

---

## Main Body — Right Panel: Inspector

Inspector is sectioned, scrollable.

### Section: Segment

- Role (EXPLAIN); Start range display "3.0s → 11.0s"; Button "Regenerate this segment" (full width, secondary)

### Section: Shot & Camera

- Three shot cards: FULL / HALF / VISUAL (image-like tiles)
- Camera preset dropdown (e.g. "HalfRight")
- Transition In dropdown (FADE); Transition Out dropdown (CUT)

### Section: Script & Subtitle

- Editable text input/textarea for narration/subtitle
- Voice profile row: avatar/icon, label "Tutor_Female_01", optional slider/number

### Section: Visuals

- Background Type dropdown (IMAGE/VIDEO)
- Asset row (id like "vid_sun_cops_01"); Buttons: Replace, Regenerate

### Section: Overlays

- Preview image (visual tile); Row with overlay text and bounds status

### Section: Validation

- Checklist: Overlay bounds OK, Shot switch OK/warning, Duration OK; Warnings in yellow.

---

## Sticky Bottom Status Bar

Height: 44px. Full width. Dark bar with subtle border top.

- **Left:** "Validation: 1 issue"; "Last saved 50 sec ago"
- **Right:** Job Logs button; Export Manifest button

---

## Required Page States

1. **Empty** (no directorJson) → CTA: Generate
2. **Draft needs review** → edits enabled
3. **Approved** → edits disabled, render enabled
4. **Rendering** → show spinner, disable render button, poll status
5. **Published** → video preview plays, export enabled

---

## Acceptance Criteria (v1)

- Layout matches reference proportions and structure.
- Segment click updates selected style + inspector content.
- Buttons exist and can be wired later.
- Preview area supports MP4 url and renders captions overlay.
- Inspector supports editing fields with local state.
