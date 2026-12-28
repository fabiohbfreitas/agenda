import { describe, expect, it } from 'vite-plus/test';

import { buildBookingIcs } from './ics.js';

describe('buildBookingIcs', () => {
  it('generates a valid RFC 5545 invite with attendees and manage URL', () => {
    const ics = buildBookingIcs({
      bookingId: 'bk-123',
      startUtc: new Date('2026-12-30T12:00:00.000Z'),
      endUtc: new Date('2026-12-30T12:30:00.000Z'),
      hostName: 'Demo Professional',
      hostEmail: 'demo@agenda.local',
      guestName: 'Jane Doe',
      guestEmail: 'jane@example.com',
      notes: 'Intro call',
      manageUrl: 'http://localhost:5173/booking/token-abc',
    });

    // Unfold RFC 5545 folded lines before asserting substrings.
    const unfolded = ics.replace(/\r?\n[ \t]/g, '');

    expect(unfolded).toContain('BEGIN:VCALENDAR');
    expect(unfolded).toContain('UID:bk-123@agenda.local');
    expect(unfolded).toContain('DTSTART:20261230T120000Z');
    expect(unfolded).toContain('DTEND:20261230T123000Z');
    expect(unfolded).toContain('demo@agenda.local');
    expect(unfolded).toContain('jane@example.com');
    expect(unfolded).toContain('Intro call');
    expect(unfolded).toContain('http://localhost:5173/booking/token-abc');
    expect(unfolded).toContain('END:VCALENDAR');
  });

  it('localizes title and description when locale is pt-BR', () => {
    const ics = buildBookingIcs({
      bookingId: 'bk-456',
      startUtc: new Date('2026-12-30T12:00:00.000Z'),
      endUtc: new Date('2026-12-30T12:30:00.000Z'),
      hostName: 'Demo Professional',
      hostEmail: 'demo@agenda.local',
      guestName: 'Maria Silva',
      guestEmail: 'maria@example.com',
      notes: 'Alinhamento inicial',
      manageUrl: 'http://localhost:5173/booking/token-pt',
      locale: 'pt-BR',
    });

    const unfolded = ics.replace(/\r?\n[ \t]/g, '');

    expect(unfolded).toContain('Agendamento com Demo Professional');
    expect(unfolded).toContain('Observações: Alinhamento inicial');
    expect(unfolded).toContain('Gerenciar agendamento: http://localhost:5173/booking/token-pt');
  });
});
