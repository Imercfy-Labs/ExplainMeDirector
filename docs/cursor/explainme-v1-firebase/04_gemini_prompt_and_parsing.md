# Google Gemini Integration (Director JSON)

## Requirements
- Use Google Gemini API (`@google/generative-ai` SDK)
- System prompt enforces: JSON ONLY, strict schema compliance, kid-safe
- Use 2-pass repair if schema fails (send Ajv errors back once)
- Model: `gemini-2.5-flash` (or configurable via `GEMINI_MODEL` env var)

## Implementation
- store prompt templates in /apps/api/src/prompts/ (or /apps/functions/src/prompts/ if using Firebase Functions)
- director.system.txt
- director.user.txt
- director.repair.txt

## Output handling
- parse JSON from Gemini response (extract from markdown code fences if present)
- normalize numeric fields (grade, targetDurationSec, segment durations) - coerce strings to numbers
- ensure required fields (narrationText, segmentId, role, shot.type) have defaults if missing
- Ajv validate
- quality validate
- if Ajv fails: repair once via Gemini with error details
- save directorJson + validation

## Configuration
- `GEMINI_API_KEY` or `GOOGLE_API_KEY` environment variable (server-side only)
- `GEMINI_MODEL` (optional, defaults to `gemini-2.5-flash`)

## Error handling
- Network errors: retry up to 2 times with exponential backoff
- Blocked content: handle gracefully, return clear error message
- Invalid JSON: attempt repair, then fail with validation errors

## Also needed later
- TTS: Google Text-to-Speech API (or any provider)
- Images: Google Imagen API, DALL-E, or alternate image generation service
