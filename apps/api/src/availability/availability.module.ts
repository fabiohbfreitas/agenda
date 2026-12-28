import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module.js';
import { AvailabilityController } from './availability.controller.js';
import {
  AVAILABILITY_REPOSITORY,
  PrismaAvailabilityRepository,
} from './availability.repository.js';

@Module({
  imports: [UsersModule],
  controllers: [AvailabilityController],
  providers: [
    {
      provide: AVAILABILITY_REPOSITORY,
      useClass: PrismaAvailabilityRepository,
    },
  ],
})
export class AvailabilityModule {}
