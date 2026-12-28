import { Module } from '@nestjs/common';

import { BookingsController } from './bookings.controller.js';
import { BOOKINGS_REPOSITORY, PrismaBookingsRepository } from './bookings.repository.js';

@Module({
  controllers: [BookingsController],
  providers: [
    {
      provide: BOOKINGS_REPOSITORY,
      useClass: PrismaBookingsRepository,
    },
  ],
})
export class BookingsModule {}
