import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import * as fs from 'fs';
import * as path from 'path';

export const RENDER_QUEUE_NAME = 'explainme.render';
// Try multiple possible log paths
const possibleLogPaths = [
  path.resolve(__dirname, '../../../../debug-2cdf4d.log'),
  path.resolve(__dirname, '../../../../../debug-2cdf4d.log'),
  path.join(process.cwd(), 'debug-2cdf4d.log'),
  path.join(process.cwd(), '../../debug-2cdf4d.log'),
];

function writeDebugLog(data: Record<string, unknown>): void {
  let lastError: Error | null = null;
  for (const logPath of possibleLogPaths) {
    try {
      const logLine = JSON.stringify({ sessionId: '2cdf4d', ...data, timestamp: Date.now() }) + '\n';
      fs.appendFileSync(logPath, logLine, 'utf8');
      return;
    } catch (e) {
      lastError = e instanceof Error ? e : new Error(String(e));
      continue;
    }
  }
  console.error('[writeDebugLog] Failed to write to all log paths:', lastError?.message);
}

type RenderJobData = { packageId: string; version: number; profile: string };

@Injectable()
export class RenderQueue {
  private readonly logger = new Logger(RenderQueue.name);

  constructor(
    @InjectQueue(RENDER_QUEUE_NAME)
    private readonly queue: Queue<RenderJobData>,
  ) {
    this.logger.log(`RenderQueue initialized for queue: ${RENDER_QUEUE_NAME}`);
  }

  async add(packageId: string, version: number, profile: string): Promise<string> {
    const jobId = `${packageId}:${version}:render:${profile}`;
    this.logger.log(`[RenderQueue] Adding job ${jobId} to queue ${RENDER_QUEUE_NAME}`);
    
    // #region agent log
    writeDebugLog({ location: 'render.queue.ts:add', message: 'RenderQueue.add called', data: { jobId, packageId, version, profile }, hypothesisId: 'A,C' });
    // #endregion
    
    try {
      const job = await this.queue.add('render', { packageId, version, profile }, { 
        jobId, 
        attempts: 3, 
        backoff: { type: 'exponential', delay: 30000 } 
      });
      
      this.logger.log(`[RenderQueue] Job ${jobId} successfully added to queue. BullMQ job ID: ${job.id}`);
      // #region agent log
      writeDebugLog({ location: 'render.queue.ts:add', message: 'Job successfully added to queue', data: { jobId, bullmqJobId: job.id }, hypothesisId: 'A,C' });
      // #endregion
      return jobId;
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      this.logger.error(`[RenderQueue] Failed to add job ${jobId} to queue: ${errorMessage}`, error instanceof Error ? error.stack : undefined);
      // #region agent log
      writeDebugLog({ location: 'render.queue.ts:add', message: 'Failed to add job to queue', data: { jobId, error: errorMessage }, hypothesisId: 'A,C' });
      // #endregion
      throw error;
    }
  }
}
