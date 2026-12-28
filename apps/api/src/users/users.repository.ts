import { DEFAULT_AVAILABILITY_RULES } from '@agenda/contracts';
import { Injectable } from '@nestjs/common';

import type { AuthUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface UserProfile {
  id: string;
  keycloakId: string;
  username: string;
  name: string;
  email: string;
  timezone: string;
  slotDurationMin: number;
  bufferMin: number;
  minNoticeHours: number;
  maxDaysAhead: number;
  blockBrazilianHolidays: boolean;
}

export interface UpdateUserProfileInput {
  username?: string | undefined;
  name?: string | undefined;
  timezone?: string | undefined;
  slotDurationMin?: number | undefined;
  bufferMin?: number | undefined;
  minNoticeHours?: number | undefined;
  maxDaysAhead?: number | undefined;
  blockBrazilianHolidays?: boolean | undefined;
}

export interface UsersRepository {
  findOrCreateFromAuth(auth: AuthUser): Promise<UserProfile>;
  updateProfile(keycloakId: string, input: UpdateUserProfileInput): Promise<UserProfile>;
  deleteByKeycloakId(keycloakId: string): Promise<void>;
}

export const USERS_REPOSITORY = Symbol('USERS_REPOSITORY');

export function normalizeUsername(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || 'user';
}

@Injectable()
export class PrismaUsersRepository implements UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findOrCreateFromAuth(auth: AuthUser): Promise<UserProfile> {
    const existing = await this.prisma.user.findUnique({
      where: { keycloakId: auth.sub },
    });
    if (existing) {
      return existing;
    }

    const baseUsername = normalizeUsername(
      auth.preferredUsername ?? auth.email.split('@')[0] ?? 'user',
    );
    const usernameTaken = await this.prisma.user.findUnique({
      where: { username: baseUsername },
    });
    const username = usernameTaken ? `${baseUsername}-${auth.sub.slice(0, 6)}` : baseUsername;

    try {
      return await this.prisma.user.create({
        data: {
          keycloakId: auth.sub,
          username,
          name: auth.name,
          email: auth.email,
          availabilityRules: {
            createMany: {
              data: [...DEFAULT_AVAILABILITY_RULES],
            },
          },
        },
      });
    } catch (error) {
      // Handle concurrent first-login requests for the same Keycloak user.
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        (error as { code?: unknown }).code === 'P2002'
      ) {
        const created = await this.prisma.user.findUnique({
          where: { keycloakId: auth.sub },
        });
        if (created) {
          return created;
        }
      }
      throw error;
    }
  }

  async updateProfile(keycloakId: string, input: UpdateUserProfileInput): Promise<UserProfile> {
    const data: Record<string, unknown> = {};
    if (input.username !== undefined) data.username = input.username;
    if (input.name !== undefined) data.name = input.name;
    if (input.timezone !== undefined) data.timezone = input.timezone;
    if (input.slotDurationMin !== undefined) data.slotDurationMin = input.slotDurationMin;
    if (input.bufferMin !== undefined) data.bufferMin = input.bufferMin;
    if (input.minNoticeHours !== undefined) data.minNoticeHours = input.minNoticeHours;
    if (input.maxDaysAhead !== undefined) data.maxDaysAhead = input.maxDaysAhead;
    if (input.blockBrazilianHolidays !== undefined) {
      data.blockBrazilianHolidays = input.blockBrazilianHolidays;
    }

    return this.prisma.user.update({
      where: { keycloakId },
      data,
    });
  }

  async deleteByKeycloakId(keycloakId: string): Promise<void> {
    await this.prisma.user.deleteMany({
      where: { keycloakId },
    });
  }
}
