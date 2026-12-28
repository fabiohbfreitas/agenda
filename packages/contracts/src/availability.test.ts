import { describe, expect, it } from 'vite-plus/test';

import {
  DEFAULT_AVAILABILITY_RULES,
  parseTimeToMinutes,
  setAvailabilitySchema,
} from './availability';

describe('parseTimeToMinutes', () => {
  it('converts HH:MM strings to minutes since midnight', () => {
    expect(parseTimeToMinutes('00:00')).toBe(0);
    expect(parseTimeToMinutes('09:30')).toBe(570);
    expect(parseTimeToMinutes('23:59')).toBe(1439);
  });
});

describe('setAvailabilitySchema', () => {
  it('accepts default weekday rules and adjacent intervals', () => {
    expect(
      setAvailabilitySchema.safeParse({ rules: [...DEFAULT_AVAILABILITY_RULES] }).success,
    ).toBe(true);

    expect(
      setAvailabilitySchema.safeParse({
        rules: [
          { weekday: 1, startTime: '09:00', endTime: '12:00' },
          { weekday: 1, startTime: '12:00', endTime: '17:00' },
        ],
      }).success,
    ).toBe(true);
  });

  it('rejects startTime >= endTime', () => {
    const result = setAvailabilitySchema.safeParse({
      rules: [{ weekday: 1, startTime: '17:00', endTime: '09:00' }],
    });
    expect(result.success).toBe(false);
  });

  it('rejects overlapping intervals on the same day', () => {
    const result = setAvailabilitySchema.safeParse({
      rules: [
        { weekday: 2, startTime: '09:00', endTime: '13:00' },
        { weekday: 2, startTime: '12:00', endTime: '17:00' },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('allows overlapping times on different days', () => {
    const result = setAvailabilitySchema.safeParse({
      rules: [
        { weekday: 1, startTime: '09:00', endTime: '12:00' },
        { weekday: 2, startTime: '09:00', endTime: '12:00' },
      ],
    });
    expect(result.success).toBe(true);
  });
});
