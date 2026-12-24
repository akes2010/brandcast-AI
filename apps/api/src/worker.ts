import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { JobRunner } from './production/runner';
import { startWorker } from './production/queue';
import { SocialService } from './social/social.service';
import { checkEnv } from './common/env';
async function main() {
  checkEnv();
  const url = process.env.REDIS_URL; if (!url) throw new Error('REDIS_URL required for the worker');
  const app = await NestFactory.createApplicationContext(AppModule); startWorker(url, app.get(JobRunner)); if ((process.env.SOCIAL_SCHEDULER ?? 'api') === 'worker') app.get(SocialService).startScheduler();
  console.log('Generation worker running');
}
main();
