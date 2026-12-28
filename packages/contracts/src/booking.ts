import { z } from 'zod';

export const supportedLocaleSchema = z.enum(['en', 'pt-BR']);
export type SupportedLocale = z.infer<typeof supportedLocaleSchema>;

export const createBookingSchema = z.object({
  startUtc: z.iso.datetime({ offset: true }),
  guestName: z.string().trim().min(1, 'Name is required').max(120),
  guestEmail: z.email('Enter a valid email address').max(200),
  notes: z.string().trim().max(1000).optional(),
  locale: supportedLocaleSchema.optional().default('en'),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const rescheduleBookingSchema = z.object({
  startUtc: z.iso.datetime({ offset: true }),
});

export type RescheduleBookingInput = z.infer<typeof rescheduleBookingSchema>;

export const bookingScopeSchema = z.enum(['upcoming', 'past', 'cancelled']);
export type BookingScope = z.infer<typeof bookingScopeSchema>;

export interface BookingConfirmation {
  id: string;
  startUtc: string;
  endUtc: string;
  guestName: string;
  guestEmail: string;
  status: 'CONFIRMED' | 'CANCELLED';
  manageToken: string;
}

export interface ManagedBooking extends BookingConfirmation {
  notes: string | null;
  host: {
    username: string;
    name: string;
    timezone: string;
    slotDurationMin: number;
  };
}

export interface HostBookingItem {
  id: string;
  startUtc: string;
  endUtc: string;
  guestName: string;
  guestEmail: string;
  notes: string | null;
  status: 'CONFIRMED' | 'CANCELLED';
  manageToken: string;
}
