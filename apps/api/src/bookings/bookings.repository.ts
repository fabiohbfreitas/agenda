import {
  computeAvailableSlots,
  getBrazilianHolidayDatesInRange,
  type BookingConfirmation,
  type BookingScope,
  type CreateBookingInput,
  type HostBookingItem,
  type ManagedBooking,
  type RescheduleBookingInput,
} from '@agenda/contracts';
import { ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { addDays } from 'date-fns';
import { formatInTimeZone } from 'date-fns-tz';
import { randomBytes } from 'node:crypto';

import { MAILER_SERVICE, type MailerService } from '../mail/mailer.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface BookingsRepository {
  createWithLock(
    username: string,
    input: CreateBookingInput,
    now: Date,
  ): Promise<BookingConfirmation>;
  findByManageToken(token: string): Promise<ManagedBooking | null>;
  cancelByManageToken(token: string): Promise<ManagedBooking>;
  rescheduleByManageToken(
    token: string,
    input: RescheduleBookingInput,
    now: Date,
  ): Promise<ManagedBooking>;
  findByHostAndScope(userId: string, scope: BookingScope, now: Date): Promise<HostBookingItem[]>;
  cancelByHost(userId: string, bookingId: string): Promise<HostBookingItem>;
}

export const BOOKINGS_REPOSITORY = Symbol('BOOKINGS_REPOSITORY');

function mapManagedBooking(booking: {
  id: string;
  startUtc: Date;
  endUtc: Date;
  guestName: string;
  guestEmail: string;
  notes: string | null;
  status: 'CONFIRMED' | 'CANCELLED';
  manageToken: string;
  user: { username: string; name: string; timezone: string; slotDurationMin: number };
}): ManagedBooking {
  return {
    id: booking.id,
    startUtc: booking.startUtc.toISOString(),
    endUtc: booking.endUtc.toISOString(),
    guestName: booking.guestName,
    guestEmail: booking.guestEmail,
    notes: booking.notes,
    status: booking.status,
    manageToken: booking.manageToken,
    host: {
      username: booking.user.username,
      name: booking.user.name,
      timezone: booking.user.timezone,
      slotDurationMin: booking.user.slotDurationMin,
    },
  };
}

@Injectable()
export class PrismaBookingsRepository implements BookingsRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(MAILER_SERVICE) private readonly mailer: MailerService,
  ) {}

  async createWithLock(
    username: string,
    input: CreateBookingInput,
    now: Date,
  ): Promise<BookingConfirmation> {
    const requestedStart = new Date(input.startUtc);

    return this.prisma.$transaction(async (tx) => {
      // Pessimistic row lock serializes concurrent booking attempts for the same host.
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE username = ${username} FOR UPDATE
      `;
      if (locked.length === 0) {
        throw new NotFoundException('User not found');
      }

      const host = await tx.user.findUnique({
        where: { username },
        include: { availabilityRules: true, dateOverrides: true },
      });
      if (!host) {
        throw new NotFoundException('User not found');
      }

      const hostDateStr = formatInTimeZone(requestedStart, host.timezone, 'yyyy-MM-dd');
      const windowStart = addDays(requestedStart, -2);
      const windowEnd = addDays(requestedStart, 2);

      const confirmed = await tx.booking.findMany({
        where: {
          userId: host.id,
          status: 'CONFIRMED',
          startUtc: { lt: windowEnd },
          endUtc: { gt: windowStart },
        },
        select: { startUtc: true, endUtc: true },
      });

      const blockedDates = host.blockBrazilianHolidays
        ? getBrazilianHolidayDatesInRange(hostDateStr, hostDateStr)
        : [];

      const available = computeAvailableSlots({
        fromDate: hostDateStr,
        toDate: hostDateStr,
        hostTimezone: host.timezone,
        slotDurationMin: host.slotDurationMin,
        bufferMin: host.bufferMin,
        minNoticeHours: host.minNoticeHours,
        maxDaysAhead: host.maxDaysAhead,
        now,
        rules: host.availabilityRules,
        busyIntervals: confirmed,
        overrides: host.dateOverrides,
        blockedDates,
      });

      const matchedSlot = available.find(
        (slot) => new Date(slot.startUtc).getTime() === requestedStart.getTime(),
      );
      if (!matchedSlot) {
        throw new ConflictException('This time slot is no longer available');
      }

      const manageToken = randomBytes(24).toString('base64url');
      const booking = await tx.booking.create({
        data: {
          userId: host.id,
          startUtc: new Date(matchedSlot.startUtc),
          endUtc: new Date(matchedSlot.endUtc),
          guestName: input.guestName,
          guestEmail: input.guestEmail,
          notes: input.notes ?? null,
          locale: input.locale ?? 'en',
          status: 'CONFIRMED',
          manageToken,
        },
      });

      // Send inside the transaction so SMTP failure rolls back the booking atomically.
      await this.mailer.sendBookingConfirmation({
        bookingId: booking.id,
        startUtc: booking.startUtc,
        endUtc: booking.endUtc,
        hostName: host.name,
        hostEmail: host.email,
        hostTimezone: host.timezone,
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
        notes: booking.notes,
        manageToken: booking.manageToken,
        locale: booking.locale === 'pt-BR' ? 'pt-BR' : 'en',
      });

      return {
        id: booking.id,
        startUtc: booking.startUtc.toISOString(),
        endUtc: booking.endUtc.toISOString(),
        guestName: booking.guestName,
        guestEmail: booking.guestEmail,
        status: booking.status,
        manageToken: booking.manageToken,
      };
    });
  }

  async findByManageToken(token: string): Promise<ManagedBooking | null> {
    const booking = await this.prisma.booking.findUnique({
      where: { manageToken: token },
      include: {
        user: {
          select: { username: true, name: true, timezone: true, slotDurationMin: true },
        },
      },
    });
    return booking ? mapManagedBooking(booking) : null;
  }

  async cancelByManageToken(token: string): Promise<ManagedBooking> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({
        where: { manageToken: token },
        include: { user: true },
      });
      if (!existing) {
        throw new NotFoundException('Booking not found');
      }
      if (existing.status === 'CANCELLED') {
        throw new ConflictException('Booking is already cancelled');
      }

      const updated = await tx.booking.update({
        where: { id: existing.id },
        data: { status: 'CANCELLED' },
        include: {
          user: {
            select: { username: true, name: true, timezone: true, slotDurationMin: true },
          },
        },
      });

      await this.mailer.sendBookingCancellation({
        bookingId: existing.id,
        startUtc: existing.startUtc,
        endUtc: existing.endUtc,
        hostName: existing.user.name,
        hostEmail: existing.user.email,
        hostTimezone: existing.user.timezone,
        guestName: existing.guestName,
        guestEmail: existing.guestEmail,
        notes: existing.notes,
        manageToken: existing.manageToken,
        locale: existing.locale === 'pt-BR' ? 'pt-BR' : 'en',
      });

      return mapManagedBooking(updated);
    });
  }

  async rescheduleByManageToken(
    token: string,
    input: RescheduleBookingInput,
    now: Date,
  ): Promise<ManagedBooking> {
    const requestedStart = new Date(input.startUtc);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findUnique({
        where: { manageToken: token },
        select: { id: true, userId: true, status: true },
      });
      if (!existing) {
        throw new NotFoundException('Booking not found');
      }
      if (existing.status === 'CANCELLED') {
        throw new ConflictException('Cancelled bookings cannot be rescheduled');
      }

      await tx.$queryRaw<Array<{ id: string }>>`
        SELECT id FROM users WHERE id = ${existing.userId} FOR UPDATE
      `;

      const host = await tx.user.findUnique({
        where: { id: existing.userId },
        include: { availabilityRules: true, dateOverrides: true },
      });
      if (!host) {
        throw new NotFoundException('Host not found');
      }

      const hostDateStr = formatInTimeZone(requestedStart, host.timezone, 'yyyy-MM-dd');
      const windowStart = addDays(requestedStart, -2);
      const windowEnd = addDays(requestedStart, 2);

      const otherConfirmed = await tx.booking.findMany({
        where: {
          userId: host.id,
          id: { not: existing.id },
          status: 'CONFIRMED',
          startUtc: { lt: windowEnd },
          endUtc: { gt: windowStart },
        },
        select: { startUtc: true, endUtc: true },
      });

      const blockedDates = host.blockBrazilianHolidays
        ? getBrazilianHolidayDatesInRange(hostDateStr, hostDateStr)
        : [];

      const available = computeAvailableSlots({
        fromDate: hostDateStr,
        toDate: hostDateStr,
        hostTimezone: host.timezone,
        slotDurationMin: host.slotDurationMin,
        bufferMin: host.bufferMin,
        minNoticeHours: host.minNoticeHours,
        maxDaysAhead: host.maxDaysAhead,
        now,
        rules: host.availabilityRules,
        busyIntervals: otherConfirmed,
        overrides: host.dateOverrides,
        blockedDates,
      });

      const matchedSlot = available.find(
        (slot) => new Date(slot.startUtc).getTime() === requestedStart.getTime(),
      );
      if (!matchedSlot) {
        throw new ConflictException('This time slot is no longer available');
      }

      const updated = await tx.booking.update({
        where: { id: existing.id },
        data: {
          startUtc: new Date(matchedSlot.startUtc),
          endUtc: new Date(matchedSlot.endUtc),
        },
        include: {
          user: {
            select: { username: true, name: true, timezone: true, slotDurationMin: true },
          },
        },
      });

      await this.mailer.sendBookingConfirmation({
        bookingId: updated.id,
        startUtc: updated.startUtc,
        endUtc: updated.endUtc,
        hostName: host.name,
        hostEmail: host.email,
        hostTimezone: host.timezone,
        guestName: updated.guestName,
        guestEmail: updated.guestEmail,
        notes: updated.notes,
        manageToken: updated.manageToken,
        locale: updated.locale === 'pt-BR' ? 'pt-BR' : 'en',
      });

      return mapManagedBooking(updated);
    });
  }

  async findByHostAndScope(
    userId: string,
    scope: BookingScope,
    now: Date,
  ): Promise<HostBookingItem[]> {
    const where =
      scope === 'cancelled'
        ? { userId, status: 'CANCELLED' as const }
        : scope === 'past'
          ? { userId, status: 'CONFIRMED' as const, startUtc: { lt: now } }
          : { userId, status: 'CONFIRMED' as const, startUtc: { gte: now } };

    const bookings = await this.prisma.booking.findMany({
      where,
      orderBy: { startUtc: scope === 'upcoming' ? 'asc' : 'desc' },
      select: {
        id: true,
        startUtc: true,
        endUtc: true,
        guestName: true,
        guestEmail: true,
        notes: true,
        status: true,
        manageToken: true,
      },
    });

    return bookings.map((b) => ({
      ...b,
      startUtc: b.startUtc.toISOString(),
      endUtc: b.endUtc.toISOString(),
    }));
  }

  async cancelByHost(userId: string, bookingId: string): Promise<HostBookingItem> {
    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.booking.findFirst({
        where: { id: bookingId, userId },
        include: { user: true },
      });
      if (!existing) {
        throw new NotFoundException('Booking not found');
      }
      if (existing.status === 'CANCELLED') {
        throw new ConflictException('Booking is already cancelled');
      }

      const updated = await tx.booking.update({
        where: { id: existing.id },
        data: { status: 'CANCELLED' },
        select: {
          id: true,
          startUtc: true,
          endUtc: true,
          guestName: true,
          guestEmail: true,
          notes: true,
          status: true,
          manageToken: true,
        },
      });

      await this.mailer.sendBookingCancellation({
        bookingId: existing.id,
        startUtc: existing.startUtc,
        endUtc: existing.endUtc,
        hostName: existing.user.name,
        hostEmail: existing.user.email,
        hostTimezone: existing.user.timezone,
        guestName: existing.guestName,
        guestEmail: existing.guestEmail,
        notes: existing.notes,
        manageToken: existing.manageToken,
        locale: existing.locale === 'pt-BR' ? 'pt-BR' : 'en',
      });

      return {
        ...updated,
        startUtc: updated.startUtc.toISOString(),
        endUtc: updated.endUtc.toISOString(),
      };
    });
  }
}
