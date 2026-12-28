import type { AvailabilityRuleInput } from '@agenda/contracts';
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

export interface AvailabilityRepository {
  findByUserId(userId: string): Promise<AvailabilityRuleInput[]>;
  replaceForUser(userId: string, rules: AvailabilityRuleInput[]): Promise<AvailabilityRuleInput[]>;
}

export const AVAILABILITY_REPOSITORY = Symbol('AVAILABILITY_REPOSITORY');

@Injectable()
export class PrismaAvailabilityRepository implements AvailabilityRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByUserId(userId: string): Promise<AvailabilityRuleInput[]> {
    return this.prisma.availabilityRule.findMany({
      where: { userId },
      select: { weekday: true, startTime: true, endTime: true },
      orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
    });
  }

  async replaceForUser(
    userId: string,
    rules: AvailabilityRuleInput[],
  ): Promise<AvailabilityRuleInput[]> {
    return this.prisma.$transaction(async (tx) => {
      await tx.availabilityRule.deleteMany({ where: { userId } });
      if (rules.length > 0) {
        await tx.availabilityRule.createMany({
          data: rules.map((rule) => ({
            userId,
            weekday: rule.weekday,
            startTime: rule.startTime,
            endTime: rule.endTime,
          })),
        });
      }
      return tx.availabilityRule.findMany({
        where: { userId },
        select: { weekday: true, startTime: true, endTime: true },
        orderBy: [{ weekday: 'asc' }, { startTime: 'asc' }],
      });
    });
  }
}
