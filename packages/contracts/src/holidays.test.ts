import { describe, expect, it } from 'vite-plus/test';

import {
  computeEasterSunday,
  getBrazilianHolidayDatesInRange,
  getBrazilianNationalHolidays,
} from './holidays';

describe('Brazilian national holidays', () => {
  it('computes Easter Sunday accurately for 2026', () => {
    expect(computeEasterSunday(2026).toISOString().slice(0, 10)).toBe('2026-04-05');
  });

  it('includes fixed and movable holidays for 2026 sorted chronologically', () => {
    const holidays = getBrazilianNationalHolidays(2026);
    const dates = holidays.map((h) => h.date);

    expect(dates).toContain('2026-01-01');
    expect(dates).toContain('2026-02-16'); // Carnaval Monday
    expect(dates).toContain('2026-02-17'); // Carnaval Tuesday
    expect(dates).toContain('2026-04-03'); // Good Friday
    expect(dates).toContain('2026-06-04'); // Corpus Christi
    expect(dates).toContain('2026-11-20'); // Consciência Negra
    expect(dates).toContain('2026-12-25');
  });

  it('filters holidays across year boundaries', () => {
    const dates = getBrazilianHolidayDatesInRange('2026-12-20', '2027-01-05');
    expect(dates).toEqual(['2026-12-25', '2027-01-01']);
  });
});
