import { dateOverrideSchema, getBrazilianNationalHolidays } from '@agenda/contracts';
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Put,
  UseGuards,
} from '@nestjs/common';

import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SlotEventsService } from '../public/slot-events.service.js';
import { USERS_REPOSITORY, type UsersRepository } from '../users/users.repository.js';
import { OVERRIDES_REPOSITORY, type OverridesRepository } from './overrides.repository.js';

@Controller('me/overrides')
@UseGuards(JwtAuthGuard)
export class OverridesController {
  constructor(
    @Inject(OVERRIDES_REPOSITORY) private readonly overrides: OverridesRepository,
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Get()
  async listOverrides(@CurrentUser() auth: AuthUser) {
    const user = await this.users.findOrCreateFromAuth(auth);
    const overrides = await this.overrides.findByUserId(user.id);
    const currentYear = new Date().getUTCFullYear();
    const holidays = [
      ...getBrazilianNationalHolidays(currentYear),
      ...getBrazilianNationalHolidays(currentYear + 1),
    ];

    return {
      overrides,
      blockBrazilianHolidays: user.blockBrazilianHolidays,
      holidays,
    };
  }

  @Put()
  async upsertOverride(@CurrentUser() auth: AuthUser, @Body() body: unknown) {
    const parsed = dateOverrideSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid override payload',
        issues: parsed.error.issues,
      });
    }

    const user = await this.users.findOrCreateFromAuth(auth);
    const saved = await this.overrides.upsert(user.id, parsed.data);
    this.slotEvents.emit(user.username, 'availability.changed', undefined, saved.date);
    return saved;
  }

  @Delete(':id')
  @HttpCode(204)
  async deleteOverride(@CurrentUser() auth: AuthUser, @Param('id') id: string) {
    const user = await this.users.findOrCreateFromAuth(auth);
    await this.overrides.deleteOwned(user.id, id);
    this.slotEvents.emit(user.username, 'availability.changed');
  }
}
