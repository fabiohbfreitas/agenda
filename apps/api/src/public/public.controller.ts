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

import { PUBLIC_REPOSITORY, type PublicRepository } from './public.repository.js';
import { SlotEventsService } from './slot-events.service.js';

@Controller('public')
export class PublicController {
  constructor(
    @Inject(PUBLIC_REPOSITORY) private readonly hosts: PublicRepository,
    private readonly slotEvents: SlotEventsService,
  ) {}

  @Get(':username')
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
  streamSlots(@Param('username') username: string) {
    return this.slotEvents.stream(username);
  }
}
