import { DEFAULT_USER_SETTINGS, updateProfileSchema } from '@agenda/contracts';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import * as Sentry from '@sentry/nestjs';

import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { SlotEventsService } from '../public/slot-events.service.js';
import { USERS_REPOSITORY, type UsersRepository } from './users.repository.js';

@ApiTags('Me')
@ApiBearerAuth('oidc')
@Controller('me')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(
    @Inject(USERS_REPOSITORY) private readonly users: UsersRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get or auto-provision the authenticated user profile' })
  @ApiResponse({ status: 200, description: 'Authenticated user profile' })
  @ApiResponse({ status: 401, description: 'Unauthorized (Problem Details)' })
  async getMe(@CurrentUser() auth: AuthUser) {
    const user = await this.users.findOrCreateFromAuth(auth);
    // Attach only the internal user ID (never email) to Sentry scope.
    Sentry.setUser({ id: user.id });
    return user;
  }

  @Patch()
  @ApiOperation({ summary: 'Update profile and scheduling rules' })
  @ApiBody({ schema: { $ref: '#/components/schemas/UpdateProfileInput' } })
  @ApiResponse({ status: 200, description: 'Updated profile' })
  @ApiResponse({ status: 400, description: 'Validation error (Problem Details)' })
  @ApiResponse({ status: 409, description: 'Username already taken (Problem Details)' })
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
      const affectsSlots =
        parsed.data.timezone !== undefined ||
        parsed.data.slotDurationMin !== undefined ||
        parsed.data.bufferMin !== undefined ||
        parsed.data.minNoticeHours !== undefined ||
        parsed.data.maxDaysAhead !== undefined ||
        parsed.data.blockBrazilianHolidays !== undefined;
      if (affectsSlots) {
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

  @Post('settings/reset')
  @ApiOperation({ summary: 'Reset scheduling settings to defaults' })
  @ApiResponse({ status: 201, description: 'Profile restored to default settings' })
  async resetSettings(@CurrentUser() auth: AuthUser) {
    await this.users.findOrCreateFromAuth(auth);
    const updated = await this.users.updateProfile(auth.sub, { ...DEFAULT_USER_SETTINGS });
    this.slotEvents.emit(updated.username, 'availability.changed');
    return updated;
  }

  @Delete()
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete authenticated user account and all related data' })
  @ApiResponse({ status: 204, description: 'Account deleted' })
  async deleteMe(@CurrentUser() auth: AuthUser) {
    await this.users.deleteByKeycloakId(auth.sub);
    Sentry.setUser(null);
  }
}
