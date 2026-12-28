import { Module } from '@nestjs/common';

import { UsersController } from './users.controller.js';
import { PrismaUsersRepository, USERS_REPOSITORY } from './users.repository.js';

@Module({
  controllers: [UsersController],
  providers: [
    {
      provide: USERS_REPOSITORY,
      useClass: PrismaUsersRepository,
    },
  ],
  exports: [USERS_REPOSITORY],
})
export class UsersModule {}
