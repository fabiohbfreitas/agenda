import { describe, expect, it, vi } from 'vite-plus/test';

import type { MailerService } from '../mail/mailer.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { PrismaBookingsRepository } from './bookings.repository.js';

describe('PrismaBookingsRepository transactional email rollback', () => {
  it('rejects inside $transaction when confirmation email fails so booking rolls back', async () => {
    const sendBookingConfirmation = vi
      .fn<MailerService['sendBookingConfirmation']>()
      .mockRejectedValue(new Error('SMTP down'));
    const mailer: MailerService = {
      sendBookingConfirmation,
      sendBookingCancellation: vi.fn<MailerService['sendBookingCancellation']>(),
    };

    const startUtc = new Date('2026-12-30T12:00:00.000Z');
    const endUtc = new Date('2026-12-30T12:30:00.000Z');

    const tx = {
      $queryRaw: vi
        .fn<() => Promise<Array<{ id: string }>>>()
        .mockResolvedValue([{ id: 'user-1' }]),
      user: {
        findUnique: vi.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'user-1',
          username: 'demo',
          name: 'Demo Professional',
          email: 'demo@agenda.local',
          timezone: 'UTC',
          slotDurationMin: 30,
          bufferMin: 0,
          minNoticeHours: 0,
          maxDaysAhead: 60,
          blockBrazilianHolidays: false,
          availabilityRules: [{ weekday: 3, startTime: '09:00', endTime: '17:00' }],
          dateOverrides: [],
        }),
      },
      booking: {
        findMany: vi.fn<() => Promise<unknown[]>>().mockResolvedValue([]),
        create: vi.fn<() => Promise<unknown>>().mockResolvedValue({
          id: 'bk-1',
          startUtc,
          endUtc,
          guestName: 'Jane Doe',
          guestEmail: 'jane@example.com',
          notes: null,
          locale: 'en',
          status: 'CONFIRMED',
          manageToken: 'tok-1',
        }),
      },
    };

    let transactionRolledBack = false;
    const prisma = {
      $transaction: vi.fn<(fn: (client: typeof tx) => Promise<unknown>) => Promise<unknown>>(
        async (fn) => {
          try {
            return await fn(tx);
          } catch (error) {
            transactionRolledBack = true;
            throw error;
          }
        },
      ),
    } as unknown as PrismaService;

    const repo = new PrismaBookingsRepository(prisma, mailer);

    await expect(
      repo.createWithLock(
        'demo',
        {
          startUtc: startUtc.toISOString(),
          guestName: 'Jane Doe',
          guestEmail: 'jane@example.com',
          locale: 'en',
        },
        new Date('2026-12-29T12:00:00.000Z'),
      ),
    ).rejects.toThrow('SMTP down');

    expect(tx.booking.create).toHaveBeenCalledTimes(1);
    expect(sendBookingConfirmation).toHaveBeenCalledTimes(1);
    expect(transactionRolledBack).toBe(true);
  });
});
