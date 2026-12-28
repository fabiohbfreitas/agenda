import { addDays, addHours, addMinutes } from 'date-fns';
import { formatInTimeZone, fromZonedTime } from 'date-fns-tz';
import { z } from 'zod';

import type { AvailabilityRuleInput } from './availability.js';
import type { DateOverrideInput } from './overrides.js';

const dateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

export const slotsQuerySchema = z.object({
  from: z.string().regex(dateOnlyRegex, 'Use YYYY-MM-DD format'),
  to: z.string().regex(dateOnlyRegex, 'Use YYYY-MM-DD format'),
});

export interface TimeSlot {
  startUtc: string;
  endUtc: string;
}

export interface BusyInterval {
  startUtc: Date;
  endUtc: Date;
}

export interface ComputeSlotsInput {
  /** Inclusive start date in YYYY-MM-DD (interpreted in hostTimezone). */
  fromDate: string;
  /** Inclusive end date in YYYY-MM-DD (interpreted in hostTimezone). */
  toDate: string;
  hostTimezone: string;
  slotDurationMin: number;
  bufferMin: number;
  minNoticeHours: number;
  maxDaysAhead: number;
  now: Date;
  rules: readonly AvailabilityRuleInput[];
  busyIntervals?: readonly BusyInterval[];
  overrides?: readonly DateOverrideInput[];
  blockedDates?: readonly string[];
}

function nextDateString(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const utc = new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
  return addDays(utc, 1).toISOString().slice(0, 10);
}

function weekdayForDate(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1)).getUTCDay();
}

function overlaps(startA: Date, endA: Date, startB: Date, endB: Date): boolean {
  return startA < endB && endA > startB;
}

/**
 * Computes bookable UTC slots for a host's date range.
 * Rules are evaluated in the host's IANA timezone so DST transitions are respected.
 */
export function computeAvailableSlots(input: ComputeSlotsInput): TimeSlot[] {
  const {
    fromDate,
    toDate,
    hostTimezone,
    slotDurationMin,
    bufferMin,
    minNoticeHours,
    maxDaysAhead,
    now,
    rules,
    busyIntervals = [],
    overrides = [],
    blockedDates = [],
  } = input;

  if (fromDate > toDate || slotDurationMin <= 0) {
    return [];
  }

  const minStart = addHours(now, minNoticeHours);
  const maxEnd = addDays(now, maxDaysAhead);

  const byWeekday = new Map<number, AvailabilityRuleInput[]>();
  for (const rule of rules) {
    const list = byWeekday.get(rule.weekday) ?? [];
    list.push(rule);
    byWeekday.set(rule.weekday, list);
  }

  const overrideByDate = new Map<string, DateOverrideInput>();
  for (const override of overrides) {
    overrideByDate.set(override.date, override);
  }
  const blockedDateSet = new Set(blockedDates);

  const slots: TimeSlot[] = [];
  let cursor = fromDate;
  let guard = 0;

  while (cursor <= toDate && guard < 400) {
    guard += 1;
    const override = overrideByDate.get(cursor);
    let dayIntervals: Array<{ startTime: string; endTime: string }>;

    if (override) {
      dayIntervals =
        override.isBlocked || !override.startTime || !override.endTime
          ? []
          : [{ startTime: override.startTime, endTime: override.endTime }];
    } else if (blockedDateSet.has(cursor)) {
      dayIntervals = [];
    } else {
      const weekday = weekdayForDate(cursor);
      dayIntervals = byWeekday.get(weekday) ?? [];
    }

    for (const rule of dayIntervals) {
      const intervalStart = fromZonedTime(`${cursor}T${rule.startTime}:00`, hostTimezone);
      const intervalEnd = fromZonedTime(`${cursor}T${rule.endTime}:00`, hostTimezone);

      let slotStart = intervalStart;
      while (true) {
        const slotEnd = addMinutes(slotStart, slotDurationMin);
        if (slotEnd > intervalEnd) {
          break;
        }

        const isWithinWindow = slotStart >= minStart && slotEnd <= maxEnd;
        const isBusy = busyIntervals.some((busy) => {
          const bufferedStart = addMinutes(busy.startUtc, -bufferMin);
          const bufferedEnd = addMinutes(busy.endUtc, bufferMin);
          return overlaps(slotStart, slotEnd, bufferedStart, bufferedEnd);
        });

        if (isWithinWindow && !isBusy) {
          slots.push({
            startUtc: slotStart.toISOString(),
            endUtc: slotEnd.toISOString(),
          });
        }

        slotStart = slotEnd;
      }
    }

    cursor = nextDateString(cursor);
  }

  slots.sort((a, b) => a.startUtc.localeCompare(b.startUtc));
  return slots;
}

/** Groups UTC slots by local date key (YYYY-MM-DD) in the visitor's timezone. */
export function groupSlotsByDate(
  slots: readonly TimeSlot[],
  visitorTimezone: string,
): Record<string, TimeSlot[]> {
  const grouped: Record<string, TimeSlot[]> = {};
  for (const slot of slots) {
    const dayKey = formatInTimeZone(new Date(slot.startUtc), visitorTimezone, 'yyyy-MM-dd');
    const list = grouped[dayKey] ?? [];
    list.push(slot);
    grouped[dayKey] = list;
  }
  return grouped;
}
