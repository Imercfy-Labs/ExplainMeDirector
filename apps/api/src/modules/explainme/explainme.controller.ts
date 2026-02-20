import { Controller, Get, Post, Put, Body, Param, ParseIntPipe, InternalServerErrorException } from '@nestjs/common';
import { ExplainMeService } from './explainme.service';
import { CreatePackageDto } from './dto/create-package.dto';
import { SaveDraftDto } from './dto/save-draft.dto';
import { ApproveDto } from './dto/approve.dto';
import { RenderDto } from './dto/render.dto';
import { SignUploadDto } from './dto/sign-upload.dto';
import { RenderCompleteDto } from './dto/render-complete.dto';
import { GenerateDirectorDto } from './dto/generate-director.dto';
import { RegenerateSegmentDto } from './dto/regenerate-segment.dto';
import { GenerateTtsDto } from './dto/generate-tts.dto';
import { GenerateImageDto } from './dto/generate-image.dto';

@Controller('explain-me')
export class ExplainMeController {
  constructor(private readonly explainMe: ExplainMeService) {}

  @Post('packages')
  async createPackage(@Body() dto: CreatePackageDto) {
    try {
      return await this.explainMe.createPackage(dto);
    } catch (e) {
      console.error('[createPackage]', e);
      throw new InternalServerErrorException(
        process.env.NODE_ENV === 'production' ? 'Internal server error' : (e instanceof Error ? e.message : String(e)),
      );
    }
  }

  @Get('packages/:packageId')
  async getPackage(@Param('packageId') packageId: string) {
    return this.explainMe.getPackage(packageId);
  }

  @Get('packages/:packageId/versions/:version')
  async getVersion(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
  ) {
    return this.explainMe.getVersion(packageId, version);
  }

  @Get('packages/:packageId/versions/:version/jobs')
  async getVersionJobs(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
  ) {
    return this.explainMe.getVersionJobs(packageId, version);
  }

  @Post('packages/:packageId/versions/:version/generate-director')
  async generateDirector(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() dto: GenerateDirectorDto,
  ) {
    return this.explainMe.generateDirector(packageId, version, {
      subject: dto.subject,
      grade: dto.grade,
      lessonTitle: dto.lessonTitle,
      conceptTitle: dto.conceptTitle,
      language: dto.language,
      targetDurationSec: dto.targetDurationSec,
      conceptText: dto.conceptText,
    });
  }

  @Post('packages/:packageId/versions/:version/regenerate-segment')
  async regenerateSegment(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() dto: RegenerateSegmentDto,
  ) {
    return this.explainMe.regenerateSegment(packageId, version, dto.segmentId, dto.instruction);
  }

  @Post('packages/:packageId/versions/:version/generate-tts')
  async generateTts(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() dto: GenerateTtsDto,
  ) {
    return this.explainMe.generateTts(packageId, version, dto.segmentId, dto.voice);
  }

  @Post('packages/:packageId/versions/:version/generate-image')
  async generateImage(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() dto: GenerateImageDto,
  ) {
    return this.explainMe.generateImage(packageId, version, dto.segmentId, dto.prompt);
  }

  @Post('packages/:packageId/versions/:version/generate-stub')
  async generateStub(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
  ) {
    return this.explainMe.generateStub(packageId, version);
  }

  @Put('packages/:packageId/versions/:version/draft')
  async saveDraft(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() dto: SaveDraftDto,
  ) {
    return this.explainMe.saveDraft(packageId, version, dto.directorJson);
  }

  @Post('packages/:packageId/versions/:version/approve')
  async approve(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() dto: ApproveDto,
  ) {
    return this.explainMe.approve(packageId, version, dto.approvedBy);
  }

  @Post('packages/:packageId/versions/:version/render')
  async render(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() dto: RenderDto,
  ) {
    // #region agent log
    const fs = require('fs');
    const path = require('path');
    const possibleLogPaths = [
      path.resolve(__dirname, '../../../../debug-2cdf4d.log'),
      path.resolve(__dirname, '../../../../../debug-2cdf4d.log'),
      path.join(process.cwd(), 'debug-2cdf4d.log'),
      path.join(process.cwd(), '../../debug-2cdf4d.log'),
    ];
    const logLine = JSON.stringify({ sessionId: '2cdf4d', location: 'explainme.controller.ts:render', message: 'Render endpoint called', data: { packageId, version, profile: dto.profile }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
    for (const logPath of possibleLogPaths) {
      try { fs.appendFileSync(logPath, logLine, 'utf8'); break; } catch (e) {}
    }
    // #endregion
    console.log(`[Controller] Render endpoint called for ${packageId}/v${version} with profile ${dto.profile}`);
    try {
      const result = await this.explainMe.triggerRender(packageId, version, dto.profile);
      // #region agent log
      const logLine2 = JSON.stringify({ sessionId: '2cdf4d', location: 'explainme.controller.ts:render', message: 'triggerRender returned successfully', data: { packageId, version, result }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
      for (const logPath of possibleLogPaths) {
        try { fs.appendFileSync(logPath, logLine2, 'utf8'); break; } catch (e) {}
      }
      // #endregion
      return result;
    } catch (error) {
      // #region agent log
      const errorMsg = error instanceof Error ? error.message : String(error);
      const logLine3 = JSON.stringify({ sessionId: '2cdf4d', location: 'explainme.controller.ts:render', message: 'triggerRender threw error', data: { packageId, version, error: errorMsg }, timestamp: Date.now(), hypothesisId: 'C' }) + '\n';
      for (const logPath of possibleLogPaths) {
        try { fs.appendFileSync(logPath, logLine3, 'utf8'); break; } catch (e) {}
      }
      // #endregion
      throw error;
    }
  }

  @Post('packages/:packageId/versions/:version/render-complete')
  async renderComplete(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
    @Body() dto: RenderCompleteDto,
  ) {
    const render = dto.render ?? {};
    await this.explainMe.markRenderComplete(packageId, version, {
      mp4Url: render.mp4Url,
      vttUrl: dto.captions?.vttUrl,
      thumbnailUrl: dto.thumbnailUrl,
      durationMs: render.durationMs,
      resolution: render.resolution,
      fps: render.fps,
      videoCodec: render.videoCodec,
      audioCodec: render.audioCodec,
    });
    return { ok: true, status: 'PUBLISHED', publishedManifestUrl: null };
  }

  @Get('packages/:packageId/versions/:version/export')
  async exportManifest(
    @Param('packageId') packageId: string,
    @Param('version', ParseIntPipe) version: number,
  ) {
    return this.explainMe.getExportManifest(packageId, version);
  }

  @Post('uploads/sign')
  async signUpload(@Body() dto: SignUploadDto) {
    const cdnBase = process.env.CDN_BASE_URL ?? 'https://cdn.example.com';
    const uploads = dto.files.map((f) => ({
      kind: f.kind,
      putUrl: 'https://example.invalid/put',
      publicCdnUrl: `${cdnBase}/${dto.packageId}/v${dto.version}/${f.fileName}`,
    }));
    return { uploads };
  }
}
