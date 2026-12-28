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

import { SlotEventsService } from '../public/slot-events.service.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

@Controller('bookings/manage/:token')
export class ManageBookingsController {
  constructor(
    @Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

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
    const cancelled = await this.bookings.cancelByManageToken(token);
    this.slotEvents.emit(cancelled.host.username, 'slot.released', cancelled.startUtc);
    return cancelled;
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

    const previous = await this.bookings.findByManageToken(token);
    const updated = await this.bookings.rescheduleByManageToken(token, parsed.data, new Date());
    if (previous) {
      this.slotEvents.emit(updated.host.username, 'slot.released', previous.startUtc);
    }
    this.slotEvents.emit(updated.host.username, 'slot.taken', updated.startUtc);
    return updated;
  }
}
