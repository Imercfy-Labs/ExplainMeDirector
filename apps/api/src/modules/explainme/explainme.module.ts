import { Module, Logger } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import * as fs from 'fs';
import * as path from 'path';
import { FirebaseModule } from './firebase.module';
import { ExplainMeController } from './explainme.controller';
import { ExplainMeService } from './explainme.service';
import { GeminiService } from './gemini.service';
import { StorageService } from './storage.service';
import { RenderQueue } from './bull/render.queue';
import { RenderWorker } from './bull/render.worker';
import { RENDER_QUEUE_NAME } from './bull/render.queue';

const redisHost = process.env.REDIS_HOST ?? 'localhost';
const redisPort = parseInt(process.env.REDIS_PORT ?? '6379', 10);
const redisPassword = process.env.REDIS_PASSWORD ?? undefined;

const logger = new Logger('ExplainMeModule');
logger.log(`Configuring BullMQ with Redis: ${redisHost}:${redisPort}${redisPassword ? ' (with password)' : ''}`);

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

// #region agent log
writeDebugLog({ location: 'explainme.module.ts', message: 'ExplainMeModule configuring BullMQ', data: { redisHost, redisPort, hasPassword: !!redisPassword }, hypothesisId: 'A' });
// #endregion

@Module({
  imports: [
    FirebaseModule,
    BullModule.forRoot({
      connection: {
        host: redisHost,
        port: redisPort,
        password: redisPassword,
      },
    }),
    BullModule.registerQueue({ name: RENDER_QUEUE_NAME }),
  ],
  controllers: [ExplainMeController],
  providers: [ExplainMeService, GeminiService, StorageService, RenderQueue, RenderWorker],
})
export class ExplainMeModule {
  constructor() {
    logger.log(`ExplainMeModule initialized. RenderWorker should start processing jobs from queue: ${RENDER_QUEUE_NAME}`);
    // #region agent log
    writeDebugLog({ location: 'explainme.module.ts:constructor', message: 'ExplainMeModule constructor called', data: { queueName: RENDER_QUEUE_NAME }, hypothesisId: 'B' });
    // #endregion
  }
}
