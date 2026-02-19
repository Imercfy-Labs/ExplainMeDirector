import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { ExplainMeService, JOB_STATUS } from '../explainme.service';
import { RENDER_QUEUE_NAME } from './render.queue';

const STUB_DELAY_MS = 5000;

@Processor(RENDER_QUEUE_NAME)
export class RenderWorker extends WorkerHost {
  constructor(private readonly explainMe: ExplainMeService) {
    super();
  }

  async process(job: Job<{ packageId: string; version: number; profile: string }>): Promise<void> {
    const { packageId, version } = job.data;
    const jobId = job.id ?? `${packageId}:${version}:render:${job.data.profile}`;
    try {
      await this.explainMe.updateJobStatus(packageId, version, String(jobId), JOB_STATUS.RUNNING, {
        logMessage: 'Render started (stub).',
      });
      await new Promise((r) => setTimeout(r, STUB_DELAY_MS));
      const mp4Url = process.env.STUB_PREVIEW_MP4_URL ?? 'http://localhost:3000/test-video.mp4';
      const vttUrl = process.env.STUB_CAPTIONS_VTT_URL ?? null;
      await this.explainMe.markRenderComplete(packageId, version, {
        mp4Url,
        vttUrl: vttUrl ?? undefined,
        durationMs: 32000,
        resolution: '1280x720',
        fps: 30,
        videoCodec: 'h264',
        audioCodec: 'aac',
      });
      await this.explainMe.updateJobStatus(packageId, version, String(jobId), JOB_STATUS.SUCCEEDED, {
        progressPct: 100,
        logMessage: 'Preview URL set.',
      });
    } catch (e) {
      await this.explainMe.updateJobStatus(packageId, version, String(jobId), JOB_STATUS.FAILED, {
        error: e instanceof Error ? e.message : String(e),
      });
      throw e;
    }
  }
}
