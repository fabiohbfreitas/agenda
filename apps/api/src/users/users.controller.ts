import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Inject,
  Patch,
  UseGuards,
} from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import { z } from 'zod';

import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SlotEventsService } from '../public/slot-events.service.js';
import { USERS_REPOSITORY, type UsersRepository } from './users.repository.js';

const updateProfileSchema = z
  .object({
    username: z
      .string()
      .min(3)
      .max(40)
      .regex(/^[a-z0-9-]+$/, 'Username can only contain lowercase letters, numbers and hyphens')
      .optional(),
    name: z.string().min(1).max(100).optional(),
    timezone: z.string().min(1).max(64).optional(),
    slotDurationMin: z.number().int().min(10).max(240).optional(),
    bufferMin: z.number().int().min(0).max(120).optional(),
    minNoticeHours: z.number().int().min(0).max(168).optional(),
    maxDaysAhead: z.number().int().min(1).max(365).optional(),
    blockBrazilianHolidays: z.boolean().optional(),
  })
  .strict();

@Controller('me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Get()
  async getMe(@CurrentUser() auth: AuthUser) {
    const user = await this.users.findOrCreateFromAuth(auth);
    // Attach only the internal user ID (never email) to Sentry scope.
    Sentry.setUser({ id: user.id });
    return user;
  }

  @Patch()
  async updateMe(@CurrentUser() auth: AuthUser, @Body() body: unknown) {
    const parsed = updateProfileSchema.safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid profile update payload',
        issues: parsed.error.issues,
      });
    }

    await this.users.findOrCreateFromAuth(auth);
    try {
      const updated = await this.users.updateProfile(auth.sub, parsed.data);
      if (parsed.data.blockBrazilianHolidays !== undefined) {
        this.slotEvents.emit(updated.username, 'availability.changed');
      }
      return updated;
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'P2002'
      ) {
        throw new ConflictException('Username is already taken');
      }
      throw error;
    }
  }
}
