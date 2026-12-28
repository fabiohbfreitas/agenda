import {
  computeAvailableSlots,
  type BookingConfirmation,
  type CreateBookingInput,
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
}

export const BOOKINGS_REPOSITORY = Symbol('BOOKINGS_REPOSITORY');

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
        include: { availabilityRules: true },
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
}
