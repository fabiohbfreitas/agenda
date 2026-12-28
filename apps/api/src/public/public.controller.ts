import {
  computeAvailableSlots,
  getBrazilianHolidayDatesInRange,
  slotsQuerySchema,
} from '@agenda/contracts';
import {
  BadRequestException,
  Controller,
  Get,
  Inject,
  NotFoundException,
  Param,
  Query,
  Sse,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';

import { PUBLIC_REPOSITORY, type PublicRepository } from './public.repository.js';
import { SlotEventsService } from './slot-events.service.js';

@ApiTags('Public')
@Controller('public')
export class PublicController {
  constructor(
    @Inject(PUBLIC_REPOSITORY) private readonly hosts: PublicRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Get(':username')
  @ApiOperation({ summary: 'Get public host profile' })
  @ApiParam({ name: 'username', example: 'demo' })
  @ApiResponse({ status: 200, description: 'Public profile' })
  @ApiResponse({ status: 404, description: 'User not found (Problem Details)' })
  async getPublicProfile(@Param('username') username: string) {
    const host = await this.hosts.findHostByUsername(username);
    if (!host) {
      throw new NotFoundException('User not found');
    }

    return {
      username: host.username,
      name: host.name,
      timezone: host.timezone,
      slotDurationMin: host.slotDurationMin,
    };
  }

  @Get(':username/slots')
  @ApiOperation({ summary: 'List available time slots within a date range' })
  @ApiParam({ name: 'username', example: 'demo' })
  @ApiQuery({ name: 'from', example: '2026-12-28' })
  @ApiQuery({ name: 'to', example: '2026-12-31' })
  @ApiResponse({ status: 200, description: 'Available slots' })
  @ApiResponse({ status: 400, description: 'Invalid query parameters (Problem Details)' })
  @ApiResponse({ status: 404, description: 'User not found (Problem Details)' })
  async getSlots(@Param('username') username: string, @Query() query: unknown) {
    const parsed = slotsQuerySchema.safeParse(query);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Invalid query parameters',
        issues: parsed.error.issues,
      });
    }

    const host = await this.hosts.findHostByUsername(username);
    if (!host) {
      throw new NotFoundException('User not found');
    }

    const blockedDates = host.blockBrazilianHolidays
      ? getBrazilianHolidayDatesInRange(parsed.data.from, parsed.data.to)
      : [];

    const slots = computeAvailableSlots({
      fromDate: parsed.data.from,
      toDate: parsed.data.to,
      hostTimezone: host.timezone,
      slotDurationMin: host.slotDurationMin,
      bufferMin: host.bufferMin,
      minNoticeHours: host.minNoticeHours,
      maxDaysAhead: host.maxDaysAhead,
      now: new Date(),
      rules: host.availabilityRules,
      busyIntervals: host.busyIntervals,
      overrides: host.overrides,
      blockedDates,
    });

    return { slots };
  }

  @Sse(':username/slots/stream')
  @ApiOperation({ summary: 'Subscribe to real-time slot and availability SSE events' })
  @ApiParam({ name: 'username', example: 'demo' })
  streamSlots(@Param('username') username: string) {
    return this.slotEvents.stream(username);
  }
}
