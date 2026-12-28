import { createBookingSchema } from '@agenda/contracts';
import { BadRequestException, Body, Controller, Inject, Param, Post } from '@nestjs/common';

import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

@Controller('public/:username/bookings')
export class BookingsController {
  constructor(@Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository) {}

  @Post()
  async createBooking(@Param('username') username: string, @Body() body: unknown) {
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid booking payload',
        issues: parsed.error.issues,
      });
    }

    return this.bookings.createWithLock(username, parsed.data, new Date());
  }
}
