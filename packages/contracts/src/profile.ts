import { z } from 'zod';

export const DEFAULT_USER_SETTINGS = {
  timezone: 'America/Sao_Paulo',
  slotDurationMin: 30,
  bufferMin: 0,
  minNoticeHours: 2,
  maxDaysAhead: 60,
  blockBrazilianHolidays: false,
} as const;

export const updateProfileSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, 'Username must be at least 3 characters')
      .max(40, 'Username must be at most 40 characters')
      .regex(/^[a-z0-9-]+$/, 'Username can only contain lowercase letters, numbers and hyphens')
      .optional(),
    name: z.string().trim().min(1, 'Name is required').max(100).optional(),
    timezone: z.string().min(1, 'Timezone is required').max(64).optional(),
    slotDurationMin: z.number().int().min(10).max(240).optional(),
    bufferMin: z.number().int().min(0).max(120).optional(),
    minNoticeHours: z.number().int().min(0).max(168).optional(),
    maxDaysAhead: z.number().int().min(1).max(365).optional(),
    blockBrazilianHolidays: z.boolean().optional(),
  })
  .strict();

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
