import { Module } from '@nestjs/common';

import { PublicController } from './public.controller.js';
import { PrismaPublicRepository, PUBLIC_REPOSITORY } from './public.repository.js';

@Module({
  controllers: [PublicController],
  providers: [
    {
      provide: PUBLIC_REPOSITORY,
      useClass: PrismaPublicRepository,
    },
  ],
})
export class PublicModule {}
