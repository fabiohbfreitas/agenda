import type { AvailabilityRuleInput } from '@agenda/contracts';
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

export interface PublicHostRecord {
  id: string;
  username: string;
  name: string;
  timezone: string;
  slotDurationMin: number;
  bufferMin: number;
  minNoticeHours: number;
  maxDaysAhead: number;
  availabilityRules: AvailabilityRuleInput[];
}

export interface PublicRepository {
  findHostByUsername(username: string): Promise<PublicHostRecord | null>;
}

export const PUBLIC_REPOSITORY = Symbol('PUBLIC_REPOSITORY');

@Injectable()
export class PrismaPublicRepository implements PublicRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findHostByUsername(username: string): Promise<PublicHostRecord | null> {
    return this.prisma.user.findUnique({
      where: { username },
      select: {
        id: true,
        username: true,
        name: true,
        timezone: true,
        slotDurationMin: true,
        bufferMin: true,
        minNoticeHours: true,
        maxDaysAhead: true,
        availabilityRules: {
          select: { weekday: true, startTime: true, endTime: true },
          orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
        },
      },
    });
  }
}
