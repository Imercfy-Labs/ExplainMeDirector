import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { ExplainMeService, JOB_STATUS } from '../explainme.service';
import { RENDER_QUEUE_NAME } from './render.queue';

const STUB_DELAY_MS = 5000;
// Try multiple possible log paths (workspace root, api dir, current dir)
const possibleLogPaths = [
  path.resolve(__dirname, '../../../../debug-2cdf4d.log'), // From dist/modules/explainme/bull to workspace root
  path.resolve(__dirname, '../../../../../debug-2cdf4d.log'), // From src/modules/explainme/bull to workspace root
  path.join(process.cwd(), 'debug-2cdf4d.log'), // Current working directory
  path.join(process.cwd(), '../../debug-2cdf4d.log'), // One level up from api dir
];
const DEBUG_LOG_PATH = possibleLogPaths[0]; // Use first path, will try others on error

function writeDebugLog(data: Record<string, unknown>): void {
  let lastError: Error | null = null;
  for (const logPath of possibleLogPaths) {
    try {
      const logLine = JSON.stringify({ sessionId: '2cdf4d', ...data, timestamp: Date.now() }) + '\n';
      fs.appendFileSync(logPath, logLine, 'utf8');
      return; // Success, exit
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      continue; // Try next path
    }
  }
  // If all paths failed, at least log to console
  console.error('[writeDebugLog] Failed to write to all log paths:', lastError?.message);
}

@Processor(RENDER_QUEUE_NAME)
export class RenderWorker extends WorkerHost {
  private readonly logger = new Logger(RenderWorker.name);

  constructor(private readonly explainMe: ExplainMeService) {
    super();
    this.logger.log(`RenderWorker initialized for queue: ${RENDER_QUEUE_NAME}`);
    // #region agent log
    writeDebugLog({ location: 'render.worker.ts:constructor', message: 'RenderWorker constructor called', data: { queueName: RENDER_QUEUE_NAME }, hypothesisId: 'B' });
    // #endregion
  }

  async process(job: Job<{ packageId: string; version: number; profile: string }>): Promise<void> {
    const { packageId, version, profile } = job.data;
    const jobId = job.id ?? `${packageId}:${version}:render:${profile}`;
    
    // #region agent log
    writeDebugLog({ location: 'render.worker.ts:process', message: 'RenderWorker.process called', data: { jobId, packageId, version, profile, bullmqJobId: job.id }, hypothesisId: 'B,D,E' });
    // #endregion
    
    this.logger.log(`[RenderWorker] Processing job ${jobId} for package ${packageId}, version ${version}, profile ${profile}`);
    
    try {
      this.logger.log(`[RenderWorker] Updating job status to RUNNING for ${jobId}`);
      await this.explainMe.updateJobStatus(packageId, version, String(jobId), JOB_STATUS.RUNNING, {
        logMessage: 'Render started (stub).',
      });
      
      this.logger.log(`[RenderWorker] Waiting ${STUB_DELAY_MS}ms (stub delay) for job ${jobId}`);
      await new Promise((r) => setTimeout(r, STUB_DELAY_MS));
      
      const mp4Url = process.env.STUB_PREVIEW_MP4_URL ?? 'http://localhost:3000/test-video.mp4';
      const vttUrl = process.env.STUB_CAPTIONS_VTT_URL ?? null;
      
      this.logger.log(`[RenderWorker] Marking render complete for ${jobId} with mp4Url: ${mp4Url}`);
      await this.explainMe.markRenderComplete(packageId, version, {
        mp4Url,
        vttUrl: vttUrl ?? undefined,
        durationMs: 32000,
        resolution: '1280x720',
        fps: 30,
        videoCodec: 'h264',
        audioCodec: 'aac',
      });
      
      this.logger.log(`[RenderWorker] Updating job status to SUCCEEDED for ${jobId}`);
      await this.explainMe.updateJobStatus(packageId, version, String(jobId), JOB_STATUS.SUCCEEDED, {
        progressPct: 100,
        logMessage: 'Preview URL set.',
      });
      
      this.logger.log(`[RenderWorker] Successfully completed job ${jobId}`);
      // #region agent log
      writeDebugLog({ location: 'render.worker.ts:process', message: 'RenderWorker job completed successfully', data: { jobId }, hypothesisId: 'E' });
      // #endregion
    } catch (e) {
      const errorMessage = e instanceof Error ? e.message : String(e);
      this.logger.error(`[RenderWorker] Job ${jobId} failed: ${errorMessage}`, e instanceof Error ? e.stack : undefined);
      // #region agent log
      writeDebugLog({ location: 'render.worker.ts:process', message: 'RenderWorker job failed', data: { jobId, error: errorMessage }, hypothesisId: 'E' });
      // #endregion
      
      try {
        await this.explainMe.updateJobStatus(packageId, version, String(jobId), JOB_STATUS.FAILED, {
          error: errorMessage,
        });
      } catch (updateError) {
        this.logger.error(`[RenderWorker] Failed to update job status to FAILED for ${jobId}: ${updateError instanceof Error ? updateError.message : String(updateError)}`);
      }
      
      throw e;
    }
  }
}
