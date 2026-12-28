import { z } from 'zod';

const timeStringRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Parses "HH:MM" into minutes since midnight. */
export function parseTimeToMinutes(value: string): number {
  const [hoursStr, minutesStr] = value.split(':');
  return Number(hoursStr) * 60 + Number(minutesStr);
}

export const availabilityRuleSchema = z
  .object({
    weekday: z.number().int().min(0).max(6),
    startTime: z.string().regex(timeStringRegex, 'Use HH:MM 24-hour format'),
    endTime: z.string().regex(timeStringRegex, 'Use HH:MM 24-hour format'),
  })
  .refine((rule) => parseTimeToMinutes(rule.startTime) < parseTimeToMinutes(rule.endTime), {
    message: 'startTime must be before endTime',
    path: ['endTime'],
  });

export type AvailabilityRuleInput = z.infer<typeof availabilityRuleSchema>;

export const DEFAULT_AVAILABILITY_RULES: readonly AvailabilityRuleInput[] = [1, 2, 3, 4, 5].map(
  (weekday) => ({
    weekday,
    startTime: '09:00',
    endTime: '17:00',
  }),
);

export const setAvailabilitySchema = z
  .object({
    rules: z.array(availabilityRuleSchema).max(70),
  })
  .superRefine(({ rules }, ctx) => {
    const byDay = new Map<number, Array<{ start: number; end: number; index: number }>>();

    rules.forEach((rule, index) => {
      const start = parseTimeToMinutes(rule.startTime);
      const end = parseTimeToMinutes(rule.endTime);
      const list = byDay.get(rule.weekday) ?? [];
      list.push({ start, end, index });
      byDay.set(rule.weekday, list);
    });

    for (const dayRules of byDay.values()) {
      const sorted = [...dayRules].sort((a, b) => a.start - b.start);
      for (let i = 1; i < sorted.length; i += 1) {
        const prev = sorted[i - 1];
        const curr = sorted[i];
        if (prev && curr && curr.start < prev.end) {
          ctx.addIssue({
            code: 'custom',
            message: 'Availability intervals on the same day cannot overlap',
            path: ['rules', curr.index],
          });
        }
      }
    }
  });

export type SetAvailabilityInput = z.infer<typeof setAvailabilitySchema>;

export const WEEKDAY_LABELS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const;
