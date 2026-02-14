import { Injectable, NotFoundException, BadRequestException, ConflictException } from '@nestjs/common';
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

const PACKAGE_ID_PREFIX = 'pkg_';

@Injectable()
export class ExplainMeService {
  private ajv: ReturnType<Ajv['compile']> | null = null;

  constructor(
    private readonly firebase: FirebaseService,
    private readonly renderQueue: RenderQueue,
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

  validateDirector(directorJson: unknown): { ajvErrors: unknown[]; qualityIssues: ValidationIssue[] } {
    const ajvErrors: unknown[] = [];
    if (this.ajv) {
      const valid = this.ajv(directorJson);
      if (!valid && this.ajv.errors) {
        ajvErrors.push(...this.ajv.errors);
      }
    }
    const qualityIssues = validateDirectorQuality((directorJson as DirectorJson) ?? { segments: [] });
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

  async getVersion(packageId: string, version: number) {
    const ref = this.firebase.versionRef(packageId, version);
    const snap = await ref.get();
    if (!snap.exists) {
      throw new NotFoundException(`Version ${packageId}/v${version} not found`);
    }
    const data = snap.data();
    return this.mapVersionDoc((data ?? {}) as Record<string, unknown>, packageId, version);
  }

  private mapVersionDoc(data: Record<string, unknown>, packageId: string, version: number) {
    const toDate = (v: unknown) => (v && typeof (v as { toDate?: () => Date }).toDate === 'function' ? (v as { toDate: () => Date }).toDate() : v);
    return {
      packageId,
      version,
      status: data.status ?? 'DRAFT',
      directorJson: data.directorJson ?? null,
      validation: data.validation ?? { ajvErrors: [], qualityIssues: [] },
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
    const validation = this.validateDirector(directorJson);
    const now = new Date();
    await ref.update({
      directorJson,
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

  async triggerRender(packageId: string, version: number, profile: 'draft_low' | 'publish_high') {
    const { ref, data } = await this.getVersionDoc(packageId, version);
    if (data.status !== VersionStatus.APPROVED) {
      throw new BadRequestException('Only APPROVED versions can be rendered');
    }
    const jobId = await this.renderQueue.add(packageId, version, profile);
    await ref.update({
      status: VersionStatus.RENDERING,
      updatedAt: new Date(),
    });
    return { ok: true, status: VersionStatus.RENDERING, jobId };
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
