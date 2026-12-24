import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { HttpException } from '@nestjs/common';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { ZodError } from 'zod';
import { AppModule } from './app.module';
import { checkEnv } from './common/env';

async function bootstrap() {
  checkEnv();
  const app = await NestFactory.create(AppModule, { rawBody: true });
  if (process.env.TRUST_PROXY) app.getHttpAdapter().getInstance().set('trust proxy', Number(process.env.TRUST_PROXY) || 1);
  app.use(helmet());
  app.use(cookieParser());
  app.useGlobalFilters({
    catch(e: any, host: any) {
      const res = host.switchToHttp().getResponse();
      if (res.headersSent) return;
      if (e instanceof ZodError) return res.status(400).json({ error: 'VALIDATION', issues: e.issues });
      if (e instanceof HttpException) {
        const status = e.getStatus();
        const body = e.getResponse();
        if (typeof body === 'object' && body !== null) {
          const msg = (body as any).message ?? e.message;
          return res.status(status).json({ ...(body as object), error: msg });
        }
        return res.status(status).json({ error: typeof body === 'string' ? body : e.message });
      }
      console.error('[unhandled]', e);
      return res.status(500).json({ error: 'INTERNAL' });
    },
  });
  app.enableShutdownHooks();
  SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, new DocumentBuilder().setTitle('BrandCast API').setVersion('1').build()));
  await app.listen(Number(process.env.API_PORT ?? 4000));
}
bootstrap();
