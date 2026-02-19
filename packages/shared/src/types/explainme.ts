export enum VersionStatus {
  DRAFT = 'DRAFT',
  NEEDS_REVIEW = 'NEEDS_REVIEW',
  APPROVED = 'APPROVED',
  RENDERING = 'RENDERING',
  PUBLISHED = 'PUBLISHED',
  FAILED = 'FAILED',
}

export type ShotType = 'FULL_TUTOR' | 'HALF_TUTOR_VISUAL' | 'FULL_VISUAL';
export type TransitionType = 'CUT' | 'FADE' | 'SLIDE';
export type SegmentRole = 'HOOK' | 'EXPLAIN' | 'EXAMPLE' | 'RECAP';

export interface DirectorOverlay {
  id: string;
  type: string;
  startMs: number;
  endMs: number;
  [key: string]: unknown;
}

/** Per-segment TTS options for Gemini TTS (voice, language, style, rate, pitch). */
export interface TtsOptions {
  model?: string;
  voice?: string;
  languageCode?: string;
  stylePrompt?: string;
  speakingRate?: number;
  pitch?: number;
}

export interface DirectorSegment {
  segmentId: string;
  role: SegmentRole;
  startHintSec: number;
  durationSec: number;
  shot: {
    type: ShotType;
    cameraPreset?: string;
    transitionIn?: TransitionType;
    transitionOut?: TransitionType;
  };
  narrationText: string;
  subtitleText?: string;
  visualPlan?: {
    backgroundType?: 'IMAGE' | 'VIDEO';
    assetPrompt?: string;
    assetId?: string;
  };
  overlays?: DirectorOverlay[];
  imageUrl?: string;
  audioUrl?: string;
  ttsOptions?: TtsOptions;
  [key: string]: unknown;
}

export interface DirectorJson {
  directorVersion: string;
  language: string;
  grade: number;
  targetDurationSec: number;
  segments: DirectorSegment[];
  globalRules?: Record<string, unknown>;
}

export interface ValidationIssue {
  path?: string;
  message: string;
  segmentId?: string;
  severity?: 'error' | 'warning';
}

export interface ExplainMePackage {
  packageId: string;
  tenantId: string;
  subjectId: string;
  grade: number;
  lessonId: string;
  conceptId: string;
  language: string;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ExplainMeVersion {
  packageId: string;
  version: number;
  status: VersionStatus;
  directorJson: DirectorJson | null;
  directorJsonHash?: string;
  draftManifestUrl?: string | null;
  publishedManifestUrl?: string | null;
  previewMp4Url?: string | null;
  captionsVttUrl?: string | null;
  thumbnailUrl?: string | null;
  renderMeta?: {
    durationMs?: number;
    resolution?: string;
    fps?: number;
    videoCodec?: string;
    audioCodec?: string;
    bitrateKbps?: number;
  };
  validation?: {
    ajvErrors: unknown[];
    qualityIssues: ValidationIssue[];
  };
  approvedBy?: string | null;
  approvedAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
  auditLog?: Array<{ at: Date; by: string; action: string; details?: unknown }>;
}
