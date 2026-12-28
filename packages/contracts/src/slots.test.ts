import { describe, expect, it } from 'vite-plus/test';

import { computeAvailableSlots, groupSlotsByDate } from './slots';

describe('computeAvailableSlots', () => {
  it('slices rules in host timezone and returns UTC ISO strings', () => {
    const slots = computeAvailableSlots({
      fromDate: '2026-05-04', // Monday
      toDate: '2026-05-04',
      hostTimezone: 'America/Sao_Paulo', // UTC-3
      slotDurationMin: 30,
      bufferMin: 0,
      minNoticeHours: 0,
      maxDaysAhead: 60,
      now: new Date('2026-05-01T00:00:00.000Z'),
      rules: [{ weekday: 1, startTime: '09:00', endTime: '10:30' }],
    });

    expect(slots).toEqual([
      { startUtc: '2026-05-04T12:00:00.000Z', endUtc: '2026-05-04T12:30:00.000Z' },
      { startUtc: '2026-05-04T12:30:00.000Z', endUtc: '2026-05-04T13:00:00.000Z' },
      { startUtc: '2026-05-04T13:00:00.000Z', endUtc: '2026-05-04T13:30:00.000Z' },
    ]);
  });

  it('respects minNoticeHours and maxDaysAhead', () => {
    const slots = computeAvailableSlots({
      fromDate: '2026-05-04',
      toDate: '2026-05-06',
      hostTimezone: 'UTC',
      slotDurationMin: 60,
      bufferMin: 0,
      minNoticeHours: 2,
      maxDaysAhead: 1,
      now: new Date('2026-05-04T09:00:00.000Z'),
      rules: [
        { weekday: 1, startTime: '09:00', endTime: '12:00' },
        { weekday: 3, startTime: '09:00', endTime: '12:00' },
      ],
    });

    expect(slots).toEqual([
      { startUtc: '2026-05-04T11:00:00.000Z', endUtc: '2026-05-04T12:00:00.000Z' },
    ]);
  });

  it('excludes busy intervals including bufferMin', () => {
    const slots = computeAvailableSlots({
      fromDate: '2026-05-04',
      toDate: '2026-05-04',
      hostTimezone: 'UTC',
      slotDurationMin: 30,
      bufferMin: 15,
      minNoticeHours: 0,
      maxDaysAhead: 60,
      now: new Date('2026-05-01T00:00:00.000Z'),
      rules: [{ weekday: 1, startTime: '09:00', endTime: '11:00' }],
      busyIntervals: [
        {
          startUtc: new Date('2026-05-04T09:30:00.000Z'),
          endUtc: new Date('2026-05-04T10:00:00.000Z'),
        },
      ],
    });

    expect(slots.map((s) => s.startUtc)).toEqual(['2026-05-04T10:30:00.000Z']);
  });

  it('handles DST spring-forward shift accurately (America/New_York)', () => {
    // 2026-03-08 is DST spring-forward in New York (EST UTC-5 -> EDT UTC-4 at 02:00)
    const slots = computeAvailableSlots({
      fromDate: '2026-03-07', // Saturday (EST UTC-5)
      toDate: '2026-03-09', // Monday (EDT UTC-4)
      hostTimezone: 'America/New_York',
      slotDurationMin: 60,
      bufferMin: 0,
      minNoticeHours: 0,
      maxDaysAhead: 60,
      now: new Date('2026-03-01T00:00:00.000Z'),
      rules: [
        { weekday: 6, startTime: '09:00', endTime: '10:00' },
        { weekday: 1, startTime: '09:00', endTime: '10:00' },
      ],
    });

    expect(slots).toEqual([
      { startUtc: '2026-03-07T14:00:00.000Z', endUtc: '2026-03-07T15:00:00.000Z' },
      { startUtc: '2026-03-09T13:00:00.000Z', endUtc: '2026-03-09T14:00:00.000Z' },
    ]);
  });

  it('groups slots under the visitor local date when timezone crosses midnight', () => {
    const slots = [
      { startUtc: '2026-05-04T23:00:00.000Z', endUtc: '2026-05-04T23:30:00.000Z' },
      { startUtc: '2026-05-05T00:30:00.000Z', endUtc: '2026-05-05T01:00:00.000Z' },
    ];

    const grouped = groupSlotsByDate(slots, 'Asia/Tokyo'); // UTC+9 -> both are 2026-05-05
    expect(Object.keys(grouped)).toEqual(['2026-05-05']);
    expect(grouped['2026-05-05']).toHaveLength(2);
  });

  it('respects blocked dates, special-hour overrides, and lets override reopen a holiday', () => {
    const base = {
      fromDate: '2026-12-24',
      toDate: '2026-12-26',
      hostTimezone: 'UTC',
      slotDurationMin: 60,
      bufferMin: 0,
      minNoticeHours: 0,
      maxDaysAhead: 60,
      now: new Date('2026-12-01T00:00:00.000Z'),
      rules: [
        { weekday: 4, startTime: '09:00', endTime: '11:00' }, // Thu Dec 24
        { weekday: 5, startTime: '09:00', endTime: '11:00' }, // Fri Dec 25 (holiday)
        { weekday: 6, startTime: '09:00', endTime: '11:00' }, // Sat Dec 26
      ],
      blockedDates: ['2026-12-25'],
    };

    const withHolidayBlocked = computeAvailableSlots({
      ...base,
      overrides: [{ date: '2026-12-24', isBlocked: true }],
    });
    expect(withHolidayBlocked.map((s) => s.startUtc)).toEqual([
      '2026-12-26T09:00:00.000Z',
      '2026-12-26T10:00:00.000Z',
    ]);

    const withHolidayReopened = computeAvailableSlots({
      ...base,
      overrides: [{ date: '2026-12-25', isBlocked: false, startTime: '10:00', endTime: '11:00' }],
    });
    expect(withHolidayReopened.map((s) => s.startUtc)).toContain('2026-12-25T10:00:00.000Z');
  });
});
