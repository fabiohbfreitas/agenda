import type { DateOverrideInput, DateOverrideRecord } from '@agenda/contracts';
import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

export interface OverridesRepository {
  findByUserId(userId: string): Promise<DateOverrideRecord[]>;
  upsert(userId: string, input: DateOverrideInput): Promise<DateOverrideRecord>;
  deleteOwned(userId: string, id: string): Promise<void>;
}

export const OVERRIDES_REPOSITORY = Symbol('OVERRIDES_REPOSITORY');

@Injectable()
export class PrismaOverridesRepository implements OverridesRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<DateOverrideRecord[]> {
    return this.prisma.dateOverride.findMany({
      where: { userId },
      select: {
        id: true,
        date: true,
        isBlocked: true,
        startTime: true,
        endTime: true,
        label: true,
      },
      orderBy: { date: 'asc' },
    });
  }

  async upsert(userId: string, input: DateOverrideInput): Promise<DateOverrideRecord> {
    const startTime = input.isBlocked ? null : (input.startTime ?? null);
    const endTime = input.isBlocked ? null : (input.endTime ?? null);
    const label = input.label?.trim() || null;

    return this.prisma.dateOverride.upsert({
      where: { userId_date: { userId, date: input.date } },
      create: {
        userId,
        date: input.date,
        isBlocked: input.isBlocked,
        startTime,
        endTime,
        label,
      },
      update: {
        isBlocked: input.isBlocked,
        startTime,
        endTime,
        label,
      },
      select: {
        id: true,
        date: true,
        isBlocked: true,
        startTime: true,
        endTime: true,
        label: true,
      },
    });
  }

  async deleteOwned(userId: string, id: string): Promise<void> {
    const existing = await this.prisma.dateOverride.findFirst({
      where: { id, userId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Override not found');
    }
    await this.prisma.dateOverride.delete({ where: { id: existing.id } });
  }
}
