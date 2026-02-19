import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { FirebaseModule } from './firebase.module';
import { ExplainMeController } from './explainme.controller';
import { ExplainMeService } from './explainme.service';
import { GeminiService } from './gemini.service';
import { StorageService } from './storage.service';
import { RenderQueue } from './bull/render.queue';
import { RenderWorker } from './bull/render.worker';
import { RENDER_QUEUE_NAME } from './bull/render.queue';

@Module({
  imports: [
    FirebaseModule,
    BullModule.forRoot({
      connection: {
        host: process.env.REDIS_HOST ?? 'localhost',
        port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
        password: process.env.REDIS_PASSWORD ?? undefined,
      },
    }),
    BullModule.registerQueue({ name: RENDER_QUEUE_NAME }),
  ],
  controllers: [ExplainMeController],
  providers: [ExplainMeService, GeminiService, StorageService, RenderQueue, RenderWorker],
})
export class ExplainMeModule {}
