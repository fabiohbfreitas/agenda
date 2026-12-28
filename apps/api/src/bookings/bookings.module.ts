import { Module } from '@nestjs/common';

import { UsersModule } from '../users/users.module.js';
import { BookingsController } from './bookings.controller.js';
import { BOOKINGS_REPOSITORY, PrismaBookingsRepository } from './bookings.repository.js';
import { HostBookingsController } from './host-bookings.controller.js';
import { ManageBookingsController } from './manage-bookings.controller.js';

@Module({
  imports: [UsersModule],
  controllers: [BookingsController, ManageBookingsController, HostBookingsController],
  providers: [
    {
      provide: BOOKINGS_REPOSITORY,
      useClass: PrismaBookingsRepository,
    },
  ],
})
export class BookingsModule {}
