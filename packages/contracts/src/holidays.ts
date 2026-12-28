import { addDays } from 'date-fns';

export interface Holiday {
  date: string; // YYYY-MM-DD
  name: string;
}

/**
 * Computes Easter Sunday for a given Gregorian year using the
 * Anonymous Gregorian algorithm (Meeus/Jones/Butcher).
 */
export function computeEasterSunday(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function toDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Returns Brazilian national holidays (fixed and movable) for the given year. */
export function getBrazilianNationalHolidays(year: number): Holiday[] {
  const easter = computeEasterSunday(year);

  const holidays: Holiday[] = [
    { date: `${year}-01-01`, name: 'Confraternização Universal' },
    { date: toDateKey(addDays(easter, -48)), name: 'Carnaval (Segunda)' },
    { date: toDateKey(addDays(easter, -47)), name: 'Carnaval (Terça)' },
    { date: toDateKey(addDays(easter, -2)), name: 'Sexta-feira Santa' },
    { date: `${year}-04-21`, name: 'Tiradentes' },
    { date: `${year}-05-01`, name: 'Dia do Trabalho' },
    { date: toDateKey(addDays(easter, 60)), name: 'Corpus Christi' },
    { date: `${year}-09-07`, name: 'Independência do Brasil' },
    { date: `${year}-10-12`, name: 'Nossa Senhora Aparecida' },
    { date: `${year}-11-02`, name: 'Finados' },
    { date: `${year}-11-15`, name: 'Proclamação da República' },
    { date: `${year}-11-20`, name: 'Dia da Consciência Negra' },
    { date: `${year}-12-25`, name: 'Natal' },
  ];

  return holidays.sort((a, b) => a.date.localeCompare(b.date));
}

/** Returns the set of Brazilian national holiday date keys covering a date range. */
export function getBrazilianHolidayDatesInRange(fromDate: string, toDate: string): string[] {
  const startYear = Number(fromDate.slice(0, 4));
  const endYear = Number(toDate.slice(0, 4));
  const dates: string[] = [];

  for (let year = startYear; year <= endYear; year += 1) {
    for (const holiday of getBrazilianNationalHolidays(year)) {
      if (holiday.date >= fromDate && holiday.date <= toDate) {
        dates.push(holiday.date);
      }
    }
  }

  return dates;
}
