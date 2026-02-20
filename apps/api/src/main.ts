import { config } from 'dotenv';
import { resolve, isAbsolute } from 'path';

// Load .env from apps/api (works when run from repo root or from apps/api)
const apiDir = resolve(__dirname, '..');
config({ path: resolve(apiDir, '.env') });

// Resolve relative Firebase credentials path so it works regardless of process.cwd()
const creds = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (creds && !isAbsolute(creds)) {
  process.env.GOOGLE_APPLICATION_CREDENTIALS = resolve(apiDir, creds);
}

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: ['http://localhost:3000', 'http://localhost:3002', 'http://127.0.0.1:3000', 'http://127.0.0.1:3002'], credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.setGlobalPrefix('api');
  const port = process.env.PORT ?? 3001;
  
  // Log Redis configuration for debugging
  const redisHost = process.env.REDIS_HOST ?? 'localhost';
  const redisPort = process.env.REDIS_PORT ?? '6379';
  console.log(`[Bootstrap] Redis configuration: ${redisHost}:${redisPort}`);
  console.log(`[Bootstrap] Starting API server...`);
  
  await app.listen(port);
  console.log(`✓ API listening on http://localhost:${port}/api`);
  console.log(`✓ RenderWorker should be initialized and ready to process jobs`);
}
bootstrap();
