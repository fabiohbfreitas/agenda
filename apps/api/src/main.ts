import 'reflect-metadata';
import './instrument.js';

import { NestFactory } from '@nestjs/core';
import { NodeAdapter } from '@nestjs/platform-node';
import helmet from 'helmet';

import { AppModule } from './app.module.js';
import { ProblemDetailsFilter } from './common/problem-details.filter.js';
import { setupOpenApi } from './openapi.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, new NodeAdapter());
  app.enableShutdownHooks();
  app.use(helmet({ contentSecurityPolicy: false }));
  app.useGlobalFilters(new ProblemDetailsFilter());
  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  });
  setupOpenApi(app);

  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port);
}

void bootstrap();
