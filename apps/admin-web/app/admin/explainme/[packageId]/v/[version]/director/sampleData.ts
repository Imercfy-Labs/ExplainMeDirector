export const sampleDirectorJson = {
  directorVersion: '1.0.0',
  language: 'en',
  grade: 4,
  targetDurationSec: 45,
  globalRules: {},
  segments: [
    { segmentId: 's1', role: 'HOOK', startHintSec: 0, durationSec: 5, shot: { type: 'FULL_TUTOR' }, narrationText: 'Hook.', subtitleText: 'Hook.' },
    { segmentId: 's2', role: 'EXPLAIN', startHintSec: 5, durationSec: 15, shot: { type: 'HALF_TUTOR_VISUAL' }, narrationText: 'Explain.', subtitleText: 'Explain.' },
    { segmentId: 's3', role: 'EXPLAIN', startHintSec: 20, durationSec: 12, shot: { type: 'FULL_VISUAL' }, narrationText: 'More.', subtitleText: 'More.' },
    { segmentId: 's4', role: 'EXAMPLE', startHintSec: 32, durationSec: 8, shot: { type: 'FULL_TUTOR' }, narrationText: 'Example.', subtitleText: 'Example.' },
    { segmentId: 's5', role: 'RECAP', startHintSec: 40, durationSec: 5, shot: { type: 'FULL_TUTOR' }, narrationText: 'Recap.', subtitleText: 'Recap.' },
  ],
};

export const sampleVersion = {
  packageId: 'pkg_demo',
  version: 1,
  status: 'NEEDS_REVIEW',
  directorJson: sampleDirectorJson,
  validation: { ajvErrors: [], qualityIssues: [] },
  previewMp4Url: null,
  captionsVttUrl: null,
  draftManifestUrl: null,
  publishedManifestUrl: null,
};
