import { rescheduleBookingSchema } from '@agenda/contracts';
import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';

import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

@Controller('bookings/manage/:token')
export class ManageBookingsController {
  constructor(@Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository) {}

  @Get()
  async getBooking(@Param('token') token: string) {
    const booking = await this.bookings.findByManageToken(token);
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    return booking;
  }

  @Post('cancel')
  async cancelBooking(@Param('token') token: string) {
    return this.bookings.cancelByManageToken(token);
  }

  @Post('reschedule')
  async rescheduleBooking(@Param('token') token: string, @Body() body: unknown) {
    const parsed = rescheduleBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid reschedule payload',
        issues: parsed.error.issues,
      });
    }

    return this.bookings.rescheduleByManageToken(token, parsed.data, new Date());
  }
}
