import { Global, Module } from '@nestjs/common';

import { PublicController } from './public.controller.js';
import { PrismaPublicRepository, PUBLIC_REPOSITORY } from './public.repository.js';
import { SlotEventsService } from './slot-events.service.js';

@Global()
@Module({
  controllers: [PublicController],
  providers: [
    {
      provide: PUBLIC_REPOSITORY,
      useClass: PrismaPublicRepository,
    },
    SlotEventsService,
  ],
  exports: [SlotEventsService],
})
export class PublicModule {}
