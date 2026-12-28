import type { SupportedLocale } from '@agenda/contracts';
import { createEvent, type EventAttributes } from 'ics';

export interface BookingIcsInput {
  bookingId: string;
  startUtc: Date;
  endUtc: Date;
  hostName: string;
  hostEmail: string;
  guestName: string;
  guestEmail: string;
  notes?: string | null;
  manageUrl: string;
  locale?: SupportedLocale;
}

function toUtcArray(date: Date): [number, number, number, number, number] {
  return [
    date.getUTCFullYear(),
    date.getUTCMonth() + 1,
    date.getUTCDate(),
    date.getUTCHours(),
    date.getUTCMinutes(),
  ];
}

/** Builds an RFC 5545 iCalendar invitation for a confirmed booking. */
export function buildBookingIcs(input: BookingIcsInput): string {
  const isPtBr = input.locale === 'pt-BR';
  const descriptionLines = isPtBr
    ? [
        `Agendamento entre ${input.hostName} e ${input.guestName}.`,
        ...(input.notes ? ['', `Observações: ${input.notes}`] : []),
        '',
        `Gerenciar agendamento: ${input.manageUrl}`,
      ]
    : [
        `Booking between ${input.hostName} and ${input.guestName}.`,
        ...(input.notes ? ['', `Notes: ${input.notes}`] : []),
        '',
        `Manage booking: ${input.manageUrl}`,
      ];

  const event: EventAttributes = {
    uid: `${input.bookingId}@agenda.local`,
    start: toUtcArray(input.startUtc),
    startInputType: 'utc',
    startOutputType: 'utc',
    end: toUtcArray(input.endUtc),
    endInputType: 'utc',
    endOutputType: 'utc',
    title: isPtBr ? `Agendamento com ${input.hostName}` : `Booking with ${input.hostName}`,
    description: descriptionLines.join('\n'),
    status: 'CONFIRMED',
    organizer: { name: input.hostName, email: input.hostEmail },
    attendees: [
      { name: input.hostName, email: input.hostEmail, role: 'REQ-PARTICIPANT' },
      { name: input.guestName, email: input.guestEmail, role: 'REQ-PARTICIPANT' },
    ],
  };

  const { error, value } = createEvent(event);
  if (error || !value) {
    throw error ?? new Error('Failed to generate ICS file');
  }
  return value;
}
