import { z } from 'zod';

import { parseTimeToMinutes } from './availability.js';

const dateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeStringRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const dateOverrideSchema = z
  .object({
    date: z.string().regex(dateOnlyRegex, 'Use YYYY-MM-DD format'),
    isBlocked: z.boolean(),
    startTime: z.string().regex(timeStringRegex, 'Use HH:MM format').nullable().optional(),
    endTime: z.string().regex(timeStringRegex, 'Use HH:MM format').nullable().optional(),
    label: z.string().trim().max(80).nullable().optional(),
  })
  .superRefine((override, ctx) => {
    if (!override.isBlocked) {
      if (!override.startTime || !override.endTime) {
        ctx.addIssue({
          code: 'custom',
          message: 'Special hours require both start and end time',
          path: ['startTime'],
        });
        return;
      }
      if (parseTimeToMinutes(override.startTime) >= parseTimeToMinutes(override.endTime)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Start time must be before end time',
          path: ['endTime'],
        });
      }
    }
  });

export type DateOverrideInput = z.infer<typeof dateOverrideSchema>;

export interface DateOverrideRecord {
  id: string;
  date: string;
  isBlocked: boolean;
  startTime: string | null;
  endTime: string | null;
  label: string | null;
}
