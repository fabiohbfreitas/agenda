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
  UseGuards,
} from '@nestjs/common';
import { ApiBody, ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';

import { SlotEventsService } from '../public/slot-events.service.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

@ApiTags('Manage Booking')
@UseGuards(ThrottlerGuard)
@Throttle({ default: { limit: 30, ttl: 60_000 } })
@Controller('bookings/manage/:token')
export class ManageBookingsController {
  constructor(
    @Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get booking details using a management token' })
  @ApiParam({ name: 'token', description: 'Secret booking management token' })
  @ApiResponse({ status: 200, description: 'Managed booking details' })
  @ApiResponse({ status: 404, description: 'Booking not found (Problem Details)' })
  async getBooking(@Param('token') token: string) {
    const booking = await this.bookings.findByManageToken(token);
    if (!booking) {
      throw new NotFoundException('Booking not found');
    }
    return booking;
  }

  @Post('cancel')
  @ApiOperation({ summary: 'Cancel a booking using a management token' })
  @ApiParam({ name: 'token', description: 'Secret booking management token' })
  @ApiResponse({ status: 201, description: 'Booking cancelled' })
  @ApiResponse({ status: 404, description: 'Booking not found (Problem Details)' })
  @ApiResponse({ status: 409, description: 'Already cancelled (Problem Details)' })
  async cancelBooking(@Param('token') token: string) {
    const cancelled = await this.bookings.cancelByManageToken(token);
    this.slotEvents.emit(cancelled.host.username, 'slot.released', cancelled.startUtc);
    return cancelled;
  }

  @Post('reschedule')
  @ApiOperation({ summary: 'Reschedule a booking using a management token' })
  @ApiParam({ name: 'token', description: 'Secret booking management token' })
  @ApiBody({ schema: { $ref: '#/components/schemas/RescheduleBookingInput' } })
  @ApiResponse({ status: 201, description: 'Booking rescheduled' })
  @ApiResponse({ status: 400, description: 'Validation error (Problem Details)' })
  @ApiResponse({ status: 404, description: 'Booking not found (Problem Details)' })
  @ApiResponse({ status: 409, description: 'Slot unavailable or cancelled (Problem Details)' })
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
