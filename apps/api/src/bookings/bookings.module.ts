import { Module } from '@nestjs/common';

import { BookingsController } from './bookings.controller.js';
import { BOOKINGS_REPOSITORY, PrismaBookingsRepository } from './bookings.repository.js';
import { ManageBookingsController } from './manage-bookings.controller.js';

@Module({
  controllers: [BookingsController, ManageBookingsController],
  providers: [
    {
      provide: BOOKINGS_REPOSITORY,
      useClass: PrismaBookingsRepository,
    },
  ],
})
export class BookingsModule {}
