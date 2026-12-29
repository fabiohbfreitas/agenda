import { createBookingSchema } from '@agenda/contracts';
import {
  BadRequestException,
  Body,
  Controller,
  Inject,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { SlotEventsService } from '../public/slot-events.service.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

@ApiTags('Bookings')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 20, ttl: 60_000 } })
@Controller('public/:username/bookings')
export class BookingsController {
  constructor(
    @Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Post()
  @ApiOperation({ summary: 'Create a public booking (serialized to prevent double-booking)' })
  @ApiParam({ name: 'username', example: 'demo' })
  @ApiBody({ schema: { $ref: '#/components/schemas/CreateBookingInput' } })
  @ApiResponse({ status: 201, description: 'Booking confirmed' })
  @ApiResponse({ status: 400, description: 'Validation error (Problem Details)' })
  @ApiResponse({ status: 404, description: 'Host not found (Problem Details)' })
  @ApiResponse({ status: 409, description: 'Slot no longer available (Problem Details)' })
  async createBooking(@Param('username') username: string, @Body() body: unknown) {
    const parsed = createBookingSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid booking payload',
        issues: parsed.error.issues,
      });
    }

    const booking = await this.bookings.createWithLock(username, parsed.data, new Date());
    this.slotEvents.emit(username, 'slot.taken', booking.startUtc);
    return booking;
  }
}
