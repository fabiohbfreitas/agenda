import { bookingScopeSchema } from '@agenda/contracts';
import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';

import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SlotEventsService } from '../public/slot-events.service.js';
import { USERS_REPOSITORY, type UsersRepository } from '../users/users.repository.js';
import { BOOKINGS_REPOSITORY, type BookingsRepository } from './bookings.repository.js';

@Controller('me/bookings')
@UseGuards(JwtAuthGuard)
export class HostBookingsController {
  constructor(
    @Inject(BOOKINGS_REPOSITORY) private readonly bookings: BookingsRepository,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Get()
  async listBookings(@CurrentUser() auth: AuthUser, @Query('scope') rawScope?: string) {
    const parsed = bookingScopeSchema.safeParse(rawScope ?? 'upcoming');
    if (!parsed.success) {
      throw new BadRequestException('Invalid scope (use upcoming, past, or cancelled)');
    }

    const user = await this.users.findOrCreateFromAuth(auth);
    const bookings = await this.bookings.findByHostAndScope(user.id, parsed.data, new Date());
    return { bookings };
  }

  @Post(':id/cancel')
  async cancelBooking(@CurrentUser() auth: AuthUser, @Param('id') id: string) {
    const user = await this.users.findOrCreateFromAuth(auth);
    const cancelled = await this.bookings.cancelByHost(user.id, id);
    this.slotEvents.emit(user.username, 'slot.released', cancelled.startUtc);
    return cancelled;
  }
}
