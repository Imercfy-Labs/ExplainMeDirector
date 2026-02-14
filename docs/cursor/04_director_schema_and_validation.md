# Director JSON + Validation

## Requirements

- Director JSON must validate against schema: `director-1.0.0.json`
- Then run quality validators:
  - total duration within ±20% of target
  - startHintSec monotonic
  - no overlaps (startHintSec + duration)
  - overlays within segment duration
  - shot diversity (min switch freq + consecutive caps)
  - must include HOOK and RECAP

## Implementation notes

- Use Ajv + ajv-formats for schema validation.
- On save draft:
  1. Ajv validate
  2. Run quality validators
  3. Persist errors/warnings in explainme_versions.validation
  4. Set status NEEDS_REVIEW

## For 1-day build

- Put schema JSON in `packages/shared/schemas/director-1.0.0.json`
- Put validators in `packages/shared/validators/directorQuality.ts`

## Schema outline (director-1.0.0.json)

- **directorVersion:** const `"1.0.0"`
- **Required:** directorVersion, language, grade, targetDurationSec, segments, globalRules
- **segments:** array, min 2 max 30
- **shot.type enum:** FULL_TUTOR | HALF_TUTOR_VISUAL | FULL_VISUAL
- **transitions enum:** CUT | FADE | SLIDE
- **overlays:** bounded 0..12000ms
