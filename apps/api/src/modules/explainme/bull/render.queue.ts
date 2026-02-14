import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';

export const RENDER_QUEUE_NAME = 'explainme.render';

type RenderJobData = { packageId: string; version: number; profile: string };

@Injectable()
export class RenderQueue {
  constructor(
    @InjectQueue(RENDER_QUEUE_NAME)
    private readonly queue: Queue<RenderJobData>,
  ) {}

  async add(packageId: string, version: number, profile: string): Promise<string> {
    const jobId = `${packageId}:${version}:render:${profile}`;
    await this.queue.add('render', { packageId, version, profile }, { jobId, attempts: 3, backoff: { type: 'exponential', delay: 30000 } });
    return jobId;
  }
}
