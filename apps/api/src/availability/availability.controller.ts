import { setAvailabilitySchema } from '@agenda/contracts';
import { BadRequestException, Body, Controller, Get, Inject, Put, UseGuards } from '@nestjs/common';

import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SlotEventsService } from '../public/slot-events.service.js';
import { USERS_REPOSITORY, type UsersRepository } from '../users/users.repository.js';
import { AVAILABILITY_REPOSITORY, type AvailabilityRepository } from './availability.repository.js';

@Controller('me/availability')
@UseGuards(JwtAuthGuard)
export class AvailabilityController {
  constructor(
    @Inject(AVAILABILITY_REPOSITORY) private readonly availability: AvailabilityRepository,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Get()
  async getAvailability(@CurrentUser() auth: AuthUser) {
    const user = await this.users.findOrCreateFromAuth(auth);
    const rules = await this.availability.findByUserId(user.id);
    return { rules };
  }

  @Put()
  async setAvailability(@CurrentUser() auth: AuthUser, @Body() body: unknown) {
    const parsed = setAvailabilitySchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid availability payload',
        issues: parsed.error.issues,
      });
    }

    const user = await this.users.findOrCreateFromAuth(auth);
    const rules = await this.availability.replaceForUser(user.id, parsed.data.rules);
    this.slotEvents.emit(user.username, 'availability.changed');
    return { rules };
  }
}
