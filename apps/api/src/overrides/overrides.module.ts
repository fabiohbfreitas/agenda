import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module.js';
import { OverridesController } from './overrides.controller.js';
import { OVERRIDES_REPOSITORY, PrismaOverridesRepository } from './overrides.repository.js';

@Module({
  imports: [UsersModule],
  controllers: [OverridesController],
  providers: [
    {
      provide: OVERRIDES_REPOSITORY,
      useClass: PrismaOverridesRepository,
    },
  ],
})
export class OverridesModule {}
