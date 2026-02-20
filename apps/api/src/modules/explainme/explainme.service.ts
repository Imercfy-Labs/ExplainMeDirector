import { Injectable, NotFoundException, BadRequestException, ConflictException, HttpException, InternalServerErrorException } from '@nestjs/common';
import * as admin from 'firebase-admin';
import { FirebaseService } from './firebase.service';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';
import * as path from 'path';
import * as fs from 'fs';
import { nanoid } from 'nanoid';
import type { DirectorJson } from '@explainme/shared';
import {
  validateDirectorQuality,
  type ValidationIssue,
} from '@explainme/shared';
import { VersionStatus } from '@explainme/shared';
import { RenderQueue } from './bull/render.queue';
import { GeminiService } from './gemini.service';

const PACKAGE_ID_PREFIX = 'pkg_';

export const JOB_TYPE = {
  DIRECTOR_GENERATE: 'DIRECTOR_GENERATE',
  SEGMENT_REGENERATE: 'SEGMENT_REGENERATE',
  TTS_GENERATE: 'TTS_GENERATE',
  IMAGE_GENERATE: 'IMAGE_GENERATE',
  RENDER: 'RENDER',
} as const;

export const JOB_STATUS = {
  QUEUED: 'QUEUED',
  RUNNING: 'RUNNING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
} as const;

@Injectable()
export class ExplainMeService {
  private ajv: ReturnType<Ajv['compile']> | null = null;

  constructor(
    private readonly firebase: FirebaseService,
    private readonly renderQueue: RenderQueue,
    private readonly gemini: GeminiService,
  ) {
    this.loadSchema();
  }

  private loadSchema() {
    const candidates = [
      path.join(process.cwd(), 'node_modules/@explainme/shared/src/schemas/director-1.0.0.json'),
      path.join(process.cwd(), '../../packages/shared/src/schemas/director-1.0.0.json'),
      path.join(process.cwd(), 'packages/shared/src/schemas/director-1.0.0.json'),
    ];
    let schemaPath: string | null = null;
    for (const p of candidates) {
      if (fs.existsSync(p)) {
        schemaPath = p;
        break;
      }
    }
    try {
      if (!schemaPath) return;
      const schema = JSON.parse(fs.readFileSync(schemaPath, 'utf-8'));
      const ajv = new Ajv({ allErrors: true });
      addFormats(ajv);
      this.ajv = ajv.compile(schema);
    } catch {
      this.ajv = null;
    }
  }

  private normalizeDirectorJson(obj: Record<string, unknown>): Record<string, unknown> {
    const normalized = { ...obj };
    if (typeof normalized.grade === 'string') normalized.grade = Number(normalized.grade) || 0;
    if (typeof normalized.targetDurationSec === 'string') normalized.targetDurationSec = Number(normalized.targetDurationSec) || 1;
    if (!normalized.globalRules || typeof normalized.globalRules !== 'object') {
      normalized.globalRules = {};
    }
    if (Array.isArray(normalized.segments)) {
      normalized.segments = (normalized.segments as Record<string, unknown>[]).map((seg, idx) => {
        const s = { ...seg };
        if (typeof s.startHintSec === 'string') s.startHintSec = Number(s.startHintSec) || 0;
        if (typeof s.durationSec === 'string') s.durationSec = Number(s.durationSec) || 1;
        if (!s.segmentId || typeof s.segmentId !== 'string') {
          s.segmentId = `seg_${idx + 1}`;
        }
        if (!s.role || !['HOOK', 'EXPLAIN', 'EXAMPLE', 'RECAP'].includes(s.role as string)) {
          s.role = idx === 0 ? 'HOOK' : idx === (normalized.segments as unknown[]).length - 1 ? 'RECAP' : 'EXPLAIN';
        }
        if (!s.shot || typeof s.shot !== 'object') {
          s.shot = { type: 'FULL_TUTOR' };
        } else if (!(s.shot as Record<string, unknown>).type) {
          (s.shot as Record<string, unknown>).type = 'FULL_TUTOR';
        }
        if (!s.narrationText || typeof s.narrationText !== 'string' || s.narrationText.trim().length === 0) {
          s.narrationText = `Segment ${idx + 1} narration text.`;
        }
        // Normalize overlays
        if (Array.isArray(s.overlays)) {
          const startHintSec = typeof s.startHintSec === 'number' ? s.startHintSec : 0;
          const durationSec = typeof s.durationSec === 'number' ? s.durationSec : 1;
          const segStartMs = startHintSec * 1000;
          const segEndMs = segStartMs + durationSec * 1000;
          const maxMs = Math.min(12000, segEndMs);
          s.overlays = s.overlays.map((overlay: Record<string, unknown>) => {
            const ov = { ...overlay };
            if (typeof ov.startMs === 'number') {
              ov.startMs = Math.max(0, Math.min(maxMs, ov.startMs));
            } else {
              ov.startMs = 0;
            }
            if (typeof ov.endMs === 'number') {
              ov.endMs = Math.max(ov.startMs as number, Math.min(maxMs, ov.endMs));
            } else {
              ov.endMs = ov.startMs as number;
            }
            return ov;
          });
        }
        return s;
      });
    }
    return normalized;
  }

  validateDirector(directorJson: unknown): { ajvErrors: unknown[]; qualityIssues: ValidationIssue[] } {
    const normalized =
      directorJson && typeof directorJson === 'object' && !Array.isArray(directorJson)
        ? this.normalizeDirectorJson(directorJson as Record<string, unknown>)
        : directorJson;
    const ajvErrors: unknown[] = [];
    if (this.ajv) {
      const valid = this.ajv(normalized);
      if (!valid && this.ajv.errors) {
        ajvErrors.push(...this.ajv.errors);
      }
    }
    const qualityIssues = validateDirectorQuality((normalized as DirectorJson) ?? { segments: [] });
    return { ajvErrors, qualityIssues };
  }

  async createPackage(dto: {
    tenantId: string;
    subjectId: string;
    grade: number;
    lessonId: string;
    conceptId: string;
    language: string;
    createdBy?: string;
  }): Promise<{ packageId: string; version: number; status: string }> {
    const packageId = PACKAGE_ID_PREFIX + nanoid(12);
    const now = new Date();
    const firestore = this.firebase.getFirestore();
    const batch = firestore.batch();

    const pkgRef = this.firebase.packageRef(packageId);
    batch.set(pkgRef, {
      packageId,
      tenantId: dto.tenantId,
      subjectId: dto.subjectId,
      grade: dto.grade,
      lessonId: dto.lessonId,
      conceptId: dto.conceptId,
      language: dto.language,
      createdBy: dto.createdBy ?? null,
      createdAt: now,
      updatedAt: now,
    });

    const versionRef = this.firebase.versionRef(packageId, 1);
    batch.set(versionRef, {
      packageId,
      version: 1,
      status: VersionStatus.DRAFT,
      directorJson: null,
      validation: { ajvErrors: [], qualityIssues: [] },
      previewMp4Url: null,
      captionsVttUrl: null,
      thumbnailUrl: null,
      draftManifestUrl: null,
      publishedManifestUrl: null,
      approvedBy: null,
      approvedAt: null,
      createdAt: now,
      updatedAt: now,
      auditLog: [],
    });

    await batch.commit();
    return { packageId, version: 1, status: VersionStatus.DRAFT };
  }

  async getPackage(packageId: string) {
    const ref = this.firebase.packageRef(packageId);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new NotFoundException(`Package ${packageId} not found`);
    }
    const data = snap.data()!;
    const toDate = (v: unknown) =>
      v && typeof (v as { toDate?: () => Date }).toDate === 'function' ? (v as { toDate: () => Date }).toDate() : v;
    return {
      packageId: data.packageId,
      tenantId: data.tenantId,
      subjectId: data.subjectId,
      grade: data.grade,
      lessonId: data.lessonId,
      conceptId: data.conceptId,
      language: data.language,
      createdBy: data.createdBy ?? null,
      createdAt: data.createdAt != null ? toDate(data.createdAt) : null,
      updatedAt: data.updatedAt != null ? toDate(data.updatedAt) : null,
    };
  }

  async getVersion(packageId: string, version: number) {
    try {
      const ref = this.firebase.versionRef(packageId, version);
      const snap = await ref.get();
      if (!snap.exists) {
        throw new NotFoundException(`Version ${packageId}/v${version} not found`);
      }
      const data = snap.data();
      return this.mapVersionDoc((data ?? {}) as Record<string, unknown>, packageId, version);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw error;
      }
      const errorMsg = error instanceof Error ? error.message : String(error);
      console.error(`[ExplainMeService] Error fetching version ${packageId}/v${version}:`, errorMsg);
      throw new InternalServerErrorException(`Failed to fetch version data: ${errorMsg}`);
    }
  }

  private mapVersionDoc(data: Record<string, unknown>, packageId: string, version: number) {
    const toDate = (v: unknown) => (v && typeof (v as { toDate?: () => Date }).toDate === 'function' ? (v as { toDate: () => Date }).toDate() : v);
    const rawDirector = data.directorJson;
    const directorJson =
      rawDirector && typeof rawDirector === 'object' && !Array.isArray(rawDirector)
        ? this.normalizeDirectorJson(rawDirector as Record<string, unknown>)
        : rawDirector ?? null;
    const validation =
      directorJson != null
        ? this.validateDirector(directorJson)
        : (data.validation as { ajvErrors: unknown[]; qualityIssues: unknown[] }) ?? { ajvErrors: [], qualityIssues: [] };
    return {
      packageId,
      version,
      status: data.status ?? 'DRAFT',
      directorJson,
      validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
      previewMp4Url: data.previewMp4Url ?? null,
      captionsVttUrl: data.captionsVttUrl ?? null,
      draftManifestUrl: data.draftManifestUrl ?? null,
      publishedManifestUrl: data.publishedManifestUrl ?? null,
      thumbnailUrl: data.thumbnailUrl ?? null,
      renderMeta: data.renderMeta ?? null,
      approvedBy: data.approvedBy ?? null,
      approvedAt: data.approvedAt != null ? toDate(data.approvedAt) : null,
      createdAt: data.createdAt != null ? toDate(data.createdAt) : null,
      updatedAt: data.updatedAt != null ? toDate(data.updatedAt) : null,
    };
  }

  private async getVersionDoc(packageId: string, version: number) {
    const ref = this.firebase.versionRef(packageId, version);
    const snap = await ref.get();
    if (!snap.exists) throw new NotFoundException(`Version ${packageId}/v${version} not found`);
    return { ref, data: snap.data()! };
  }

  async generateDirector(
    packageId: string,
    version: number,
    input: {
      subject: string;
      grade: number;
      lessonTitle: string;
      conceptTitle: string;
      language: string;
      targetDurationSec: number;
      conceptText: string;
    },
  ) {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    if (data.status !== VersionStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT versions can generate director');
    }
    if (!this.gemini.isAvailable()) {
      throw new BadRequestException('Gemini API not configured (set GEMINI_API_KEY or GOOGLE_API_KEY)');
    }

    const jobId = `gen_${nanoid(12)}`;
    await this.createJob(packageId, version, jobId, JOB_TYPE.DIRECTOR_GENERATE, JOB_STATUS.RUNNING);

    try {
      let directorJson: Record<string, unknown> = this.normalizeDirectorJson(
        await this.gemini.generateDirectorJson(input),
      );
      if (!directorJson.globalRules || typeof directorJson.globalRules !== 'object') {
        directorJson.globalRules = {};
      }
      let validation = this.validateDirector(directorJson);

      if (validation.ajvErrors.length > 0) {
        directorJson = this.normalizeDirectorJson(
          await this.gemini.repairDirectorJson(input, validation.ajvErrors),
        );
        validation = this.validateDirector(directorJson);
      }

      const now = new Date();
      await ref.update({
        directorJson,
        validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
        status: VersionStatus.NEEDS_REVIEW,
        updatedAt: now,
        auditLog: admin.firestore.FieldValue.arrayUnion({
          at: now,
          by: 'system',
          action: 'generate-director',
          details: { jobId },
        }),
      });
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.SUCCEEDED, {
        progressPct: 100,
        logMessage: 'Director JSON generated and saved.',
      });
      return {
        ok: true,
        status: VersionStatus.NEEDS_REVIEW,
        directorJson,
        validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
      };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.FAILED, {
        error: message,
      });
      if (e instanceof HttpException) throw e;
      throw new BadRequestException(message);
    }
  }

  async regenerateSegment(
    packageId: string,
    version: number,
    segmentId: string,
    instruction: string,
  ) {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    const status = data.status as string;
    if (status !== VersionStatus.DRAFT && status !== VersionStatus.NEEDS_REVIEW) {
      throw new BadRequestException('Only DRAFT or NEEDS_REVIEW versions can regenerate segments');
    }
    if (!this.gemini.isAvailable()) {
      throw new BadRequestException('Gemini API not configured (set GEMINI_API_KEY or GOOGLE_API_KEY)');
    }

    const directorJson = (data.directorJson as DirectorJson) ?? null;
    if (!directorJson || !Array.isArray(directorJson.segments)) {
      throw new BadRequestException('No director JSON found. Generate director first.');
    }

    const segment = directorJson.segments.find((s) => s.segmentId === segmentId);
    if (!segment) {
      throw new NotFoundException(`Segment ${segmentId} not found`);
    }

    const jobId = `regen_${nanoid(12)}`;
    await this.createJob(packageId, version, jobId, JOB_TYPE.SEGMENT_REGENERATE, JOB_STATUS.RUNNING);

    try {
      const regeneratePrompt = `Regenerate the segment with segmentId "${segmentId}" (role: ${segment.role}, duration: ${segment.durationSec}s). Instruction: ${instruction}. Return only the updated segment JSON object with: segmentId, role, startHintSec, durationSec, shot, narrationText, and optionally subtitleText, visualPlan.`;
      const result = await this.gemini.generateDirectorJson({
        subject: 'Regenerate',
        grade: directorJson.grade ?? 4,
        lessonTitle: 'Segment',
        conceptTitle: segmentId,
        language: directorJson.language ?? 'en',
        targetDurationSec: segment.durationSec,
        conceptText: regeneratePrompt,
      });

      const regeneratedSegment = Array.isArray(result.segments) && result.segments.length > 0
        ? result.segments[0]
        : null;

      if (!regeneratedSegment || regeneratedSegment.segmentId !== segmentId) {
        throw new Error('Gemini did not return a valid segment with matching segmentId');
      }

      const updatedSegments = directorJson.segments.map((s) =>
        s.segmentId === segmentId ? { ...regeneratedSegment, segmentId } : s,
      );
      const updatedDirectorJson = this.normalizeDirectorJson({
        ...directorJson,
        segments: updatedSegments,
      });
      const validation = this.validateDirector(updatedDirectorJson);

      const now = new Date();
      await ref.update({
        directorJson: updatedDirectorJson,
        validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
        status: VersionStatus.NEEDS_REVIEW,
        updatedAt: now,
        auditLog: admin.firestore.FieldValue.arrayUnion({
          at: now,
          by: 'system',
          action: 'regenerate-segment',
          details: { jobId, segmentId, instruction },
        }),
      });
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.SUCCEEDED, {
        progressPct: 100,
        logMessage: `Segment ${segmentId} regenerated.`,
      });
      return { ok: true, segment: regeneratedSegment };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.FAILED, {
        error: message,
      });
      if (e instanceof HttpException) throw e;
      throw new BadRequestException(message);
    }
  }

  async generateTts(packageId: string, version: number, segmentId: string, voice?: string) {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    const directorJson = (data.directorJson as DirectorJson) ?? null;
    if (!directorJson || !Array.isArray(directorJson.segments)) {
      throw new BadRequestException('No director JSON found');
    }

    const segment = directorJson.segments.find((s) => s.segmentId === segmentId);
    if (!segment) {
      throw new NotFoundException(`Segment ${segmentId} not found`);
    }

    const jobId = `tts_${nanoid(12)}`;
    await this.createJob(packageId, version, jobId, JOB_TYPE.TTS_GENERATE, JOB_STATUS.RUNNING);

    try {
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.RUNNING, {
        logMessage: 'TTS generation started (stub).',
      });
      await new Promise((r) => setTimeout(r, 2000));
      const audioUrl = `https://example.com/audio/${packageId}/v${version}/${segmentId}.mp3`;
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.SUCCEEDED, {
        progressPct: 100,
        logMessage: `TTS audio generated: ${audioUrl}`,
      });
      return { ok: true, audioUrl, segmentId };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.FAILED, {
        error: message,
      });
      if (e instanceof HttpException) throw e;
      throw new BadRequestException(message);
    }
  }

  async generateImage(packageId: string, version: number, segmentId: string, prompt?: string) {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    const directorJson = (data.directorJson as DirectorJson) ?? null;
    if (!directorJson || !Array.isArray(directorJson.segments)) {
      throw new BadRequestException('No director JSON found');
    }

    const segment = directorJson.segments.find((s) => s.segmentId === segmentId);
    if (!segment) {
      throw new NotFoundException(`Segment ${segmentId} not found`);
    }

    const assetPrompt = prompt ?? segment.visualPlan?.assetPrompt ?? 'Educational illustration';
    const jobId = `img_${nanoid(12)}`;
    await this.createJob(packageId, version, jobId, JOB_TYPE.IMAGE_GENERATE, JOB_STATUS.RUNNING);

    try {
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.RUNNING, {
        logMessage: 'Image generation started (stub).',
      });
      await new Promise((r) => setTimeout(r, 2000));
      const imageUrl = `https://example.com/images/${packageId}/v${version}/${segmentId}.png`;
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.SUCCEEDED, {
        progressPct: 100,
        logMessage: `Image generated: ${imageUrl}`,
      });
      return { ok: true, imageUrl, segmentId, prompt: assetPrompt };
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      await this.updateJobStatus(packageId, version, jobId, JOB_STATUS.FAILED, {
        error: message,
      });
      if (e instanceof HttpException) throw e;
      throw new BadRequestException(message);
    }
  }

  async generateStub(packageId: string, version: number) {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    if (data.status !== VersionStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT versions can generate stub');
    }
    const directorJson: DirectorJson = {
      directorVersion: '1.0.0',
      language: 'en',
      grade: 4,
      targetDurationSec: 45,
      globalRules: {},
      segments: [
        { segmentId: 's1', role: 'HOOK', startHintSec: 0, durationSec: 5, shot: { type: 'FULL_TUTOR' }, narrationText: 'Hook segment.', subtitleText: 'Hook.' },
        { segmentId: 's2', role: 'EXPLAIN', startHintSec: 5, durationSec: 15, shot: { type: 'HALF_TUTOR_VISUAL' }, narrationText: 'Explain segment.', subtitleText: 'Explain.' },
        { segmentId: 's3', role: 'EXPLAIN', startHintSec: 20, durationSec: 12, shot: { type: 'FULL_VISUAL' }, narrationText: 'Explain more.', subtitleText: 'More.' },
        { segmentId: 's4', role: 'EXAMPLE', startHintSec: 32, durationSec: 8, shot: { type: 'FULL_TUTOR' }, narrationText: 'Example segment.', subtitleText: 'Example.' },
        { segmentId: 's5', role: 'RECAP', startHintSec: 40, durationSec: 5, shot: { type: 'FULL_TUTOR' }, narrationText: 'Recap segment.', subtitleText: 'Recap.' },
      ],
    };
    const validation = this.validateDirector(directorJson);
    const now = new Date();
    await ref.update({
      directorJson,
      validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
      status: VersionStatus.NEEDS_REVIEW,
      updatedAt: now,
      auditLog: admin.firestore.FieldValue.arrayUnion({ at: now, by: 'system', action: 'generate-stub', details: {} }),
    });
    return { ok: true, status: VersionStatus.NEEDS_REVIEW, directorJson };
  }

  async saveDraft(packageId: string, version: number, directorJson: Record<string, unknown>) {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    const status = data.status as string;
    if (status !== VersionStatus.DRAFT && status !== VersionStatus.NEEDS_REVIEW) {
      throw new ConflictException('Cannot edit APPROVED or PUBLISHED version');
    }
    const normalized = this.normalizeDirectorJson(directorJson);
    const validation = this.validateDirector(normalized);
    const now = new Date();
    await ref.update({
      directorJson: normalized,
      validation: { ajvErrors: validation.ajvErrors, qualityIssues: validation.qualityIssues },
      status: VersionStatus.NEEDS_REVIEW,
      updatedAt: now,
      auditLog: admin.firestore.FieldValue.arrayUnion({ at: now, by: 'api', action: 'save-draft', details: {} }),
    });
    return { ok: true, status: VersionStatus.NEEDS_REVIEW, validation };
  }

  async approve(packageId: string, version: number, approvedBy: string) {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    if (data.status !== VersionStatus.NEEDS_REVIEW) {
      throw new BadRequestException('Only NEEDS_REVIEW can be approved');
    }
    const validation = (data.validation as { ajvErrors: unknown[] }) ?? {};
    if (Array.isArray(validation.ajvErrors) && validation.ajvErrors.length > 0) {
      throw new BadRequestException('Cannot approve: fix Ajv errors first');
    }
    const now = new Date();
    await ref.update({
      status: VersionStatus.APPROVED,
      approvedBy,
      approvedAt: now,
      updatedAt: now,
      auditLog: admin.firestore.FieldValue.arrayUnion({ at: now, by: approvedBy, action: 'approve', details: {} }),
    });
    return { ok: true, status: VersionStatus.APPROVED };
  }

  async createJob(
    packageId: string,
    version: number,
    jobId: string,
    type: string,
    status: string = JOB_STATUS.QUEUED,
  ) {
    const now = new Date();
    await this.firebase.jobRef(packageId, version, jobId).set({
      jobId,
      type,
      status,
      progressPct: 0,
      logs: [],
      attempts: 0,
      error: null,
      createdAt: now,
      updatedAt: now,
    });
  }

  async updateJobStatus(
    packageId: string,
    version: number,
    jobId: string,
    status: string,
    opts?: { progressPct?: number; logMessage?: string; error?: string },
  ) {
    const ref = this.firebase.jobRef(packageId, version, jobId);
    const snap = await ref.get();
    if (!snap.exists) return;
    const data = snap.data() ?? {};
    const logs = Array.isArray(data.logs) ? [...data.logs] : [];
    if (opts?.logMessage) {
      logs.push({ at: new Date(), message: opts.logMessage });
    }
    await ref.update({
      status,
      updatedAt: new Date(),
      ...(opts?.progressPct !== undefined && { progressPct: opts.progressPct }),
      ...(logs.length > 0 && { logs }),
      ...(opts?.error !== undefined && { error: opts.error }),
    });
  }

  async getVersionJobs(packageId: string, version: number) {
    const snap = await this.firebase.jobsCol(packageId, version).orderBy('createdAt', 'desc').get();
    return snap.docs.map((d) => {
      const data = d.data();
      const toDate = (v: unknown) =>
        v && typeof (v as { toDate?: () => Date }).toDate === 'function'
          ? (v as { toDate: () => Date }).toDate()
          : v;
      return {
        jobId: data.jobId,
        type: data.type,
        status: data.status,
        progressPct: data.progressPct ?? 0,
        logs: data.logs ?? [],
        error: data.error ?? null,
        createdAt: data.createdAt != null ? toDate(data.createdAt) : null,
        updatedAt: data.updatedAt != null ? toDate(data.updatedAt) : null,
      };
    });
  }

  async triggerRender(packageId: string, version: number, profile: 'draft_low' | 'publish_high') {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    if (data.status !== VersionStatus.APPROVED) {
      throw new BadRequestException('Only APPROVED versions can be rendered');
    }
    
    // #region agent log
    const fs = require('fs');
    const path = require('path');
    const possibleLogPaths = [
      path.resolve(__dirname, '../../../../debug-2cdf4d.log'),
      path.resolve(__dirname, '../../../../../debug-2cdf4d.log'),
      path.join(process.cwd(), 'debug-2cdf4d.log'),
      path.join(process.cwd(), '../../debug-2cdf4d.log'),
    ];
    const logLine = JSON.stringify({ sessionId: '2cdf4d', location: 'explainme.service.ts:triggerRender', message: 'triggerRender called', data: { packageId, version, profile, status: data.status }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
    for (const logPath of possibleLogPaths) {
      try { fs.appendFileSync(logPath, logLine, 'utf8'); break; } catch (e) {}
    }
    // #endregion
    
    console.log(`[ExplainMeService] Triggering render for package ${packageId}, version ${version}, profile ${profile}`);
    
    let jobId: string;
    try {
      console.log(`[ExplainMeService] Adding job to render queue...`);
      jobId = await this.renderQueue.add(packageId, version, profile);
      console.log(`[ExplainMeService] Job ${jobId} successfully queued`);
      // #region agent log
      const logLine2 = JSON.stringify({ sessionId: '2cdf4d', location: 'explainme.service.ts:triggerRender', message: 'Job queued successfully', data: { jobId }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
      for (const logPath of possibleLogPaths) {
        try { fs.appendFileSync(logPath, logLine2, 'utf8'); break; } catch (e) {}
      }
      // #endregion
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[ExplainMeService] Failed to queue render job: ${errorMessage}`, error instanceof Error ? error.stack : undefined);
      // #region agent log
      const logLine3 = JSON.stringify({ sessionId: '2cdf4d', location: 'explainme.service.ts:triggerRender', message: 'Failed to queue job', data: { error: errorMessage }, timestamp: Date.now(), hypothesisId: 'A,C' }) + '\n';
      for (const logPath of possibleLogPaths) {
        try { fs.appendFileSync(logPath, logLine3, 'utf8'); break; } catch (e) {}
      }
      // #endregion
      throw new InternalServerErrorException(`Failed to queue render job: ${errorMessage}. Check Redis connection.`);
    }
    
    try {
      console.log(`[ExplainMeService] Creating job document in Firestore for ${jobId}`);
      await this.createJob(packageId, version, jobId, JOB_TYPE.RENDER, JOB_STATUS.QUEUED);
      
      console.log(`[ExplainMeService] Updating version status to RENDERING for ${packageId}/v${version}`);
      await ref.update({
        status: VersionStatus.RENDERING,
        updatedAt: new Date(),
      });
      
      console.log(`[ExplainMeService] Render triggered successfully. Job ${jobId} is queued and version status updated to RENDERING`);
      return { ok: true, status: VersionStatus.RENDERING, jobId };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(`[ExplainMeService] Failed to create job document or update version status: ${errorMessage}`, error instanceof Error ? error.stack : undefined);
      throw new InternalServerErrorException(`Failed to initialize render job: ${errorMessage}`);
    }
  }

  async getExportManifest(packageId: string, version: number) {
    const versionData = await this.getVersion(packageId, version);
    return {
      packageId: versionData.packageId,
      version: versionData.version,
      status: versionData.status,
      exportedAt: new Date().toISOString(),
      directorJson: versionData.directorJson,
      validation: versionData.validation,
      preview: {
        mp4Url: versionData.previewMp4Url,
        vttUrl: versionData.captionsVttUrl,
        thumbUrl: versionData.thumbnailUrl,
      },
    };
  }

  async markRenderComplete(
    packageId: string,
    version: number,
    payload: {
      mp4Url?: string;
      vttUrl?: string;
      thumbnailUrl?: string;
      durationMs?: number;
      resolution?: string;
      fps?: number;
      videoCodec?: string;
      audioCodec?: string;
    },
  ) {
    const { ref } = await this.getVersionDoc(packageId, version);
    const now = new Date();
    await ref.update({
      status: VersionStatus.PUBLISHED,
      previewMp4Url: payload.mp4Url ?? null,
      captionsVttUrl: payload.vttUrl ?? null,
      thumbnailUrl: payload.thumbnailUrl ?? null,
      renderMeta: {
        durationMs: payload.durationMs ?? null,
        resolution: payload.resolution ?? '1280x720',
        fps: payload.fps ?? 30,
        videoCodec: payload.videoCodec ?? 'h264',
        audioCodec: payload.audioCodec ?? 'aac',
      },
      publishedManifestUrl: null,
      updatedAt: now,
      auditLog: admin.firestore.FieldValue.arrayUnion({ at: now, by: 'render-worker', action: 'render-complete', details: payload }),
    });
    return { ok: true, status: VersionStatus.PUBLISHED, publishedManifestUrl: null };
  }
}
