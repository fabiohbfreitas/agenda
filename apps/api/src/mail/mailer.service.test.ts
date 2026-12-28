import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';

const sendMailMock = vi.fn<(...args: unknown[]) => Promise<void>>();

vi.mock('nodemailer', () => ({
  default: {
    createTransport: () => ({
      sendMail: sendMailMock,
    }),
  },
}));

import { SmtpMailerService } from './mailer.service.js';

describe('SmtpMailerService', () => {
  beforeEach(() => {
    sendMailMock.mockReset();
    sendMailMock.mockResolvedValue(undefined);
  });

  const basePayload = {
    bookingId: 'bk-1',
    startUtc: new Date('2026-12-30T12:00:00.000Z'),
    endUtc: new Date('2026-12-30T12:30:00.000Z'),
    hostName: 'Demo <Host>',
    hostEmail: 'demo@agenda.local',
    hostTimezone: 'UTC',
    guestName: 'Maria Silva',
    guestEmail: 'maria@example.com',
    notes: '<script>alert(1)</script>',
    manageToken: 'tok-123',
  };

  it('sends localized pt-BR confirmation email with escaped HTML and .ics attachment', async () => {
    const service = new SmtpMailerService();
    await service.sendBookingConfirmation({ ...basePayload, locale: 'pt-BR' });

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mail = sendMailMock.mock.calls[0]?.[0] as {
      to: string[];
      subject: string;
      html: string;
      text: string;
      attachments: Array<{ filename: string; contentType: string; content: string }>;
    };

    expect(mail.to).toEqual(['maria@example.com', 'demo@agenda.local']);
    expect(mail.subject).toMatch(/^Confirmado: Agendamento com Demo <Host>/);
    expect(mail.html).toContain('Agendamento confirmado');
    expect(mail.html).toContain('Demo &lt;Host&gt;');
    expect(mail.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(mail.html).not.toContain('<script>');
    expect(mail.attachments).toHaveLength(1);
    expect(mail.attachments[0]?.filename).toBe('invite.ics');
    expect(mail.attachments[0]?.contentType).toContain('text/calendar');
  });

  it('sends localized en cancellation email with escaped HTML', async () => {
    const service = new SmtpMailerService();
    await service.sendBookingCancellation({ ...basePayload, locale: 'en' });

    expect(sendMailMock).toHaveBeenCalledTimes(1);
    const mail = sendMailMock.mock.calls[0]?.[0] as {
      subject: string;
      html: string;
    };

    expect(mail.subject).toMatch(/^Cancelled: Booking with Demo <Host>/);
    expect(mail.html).toContain('Booking cancelled');
    expect(mail.html).toContain('Demo &lt;Host&gt;');
  });
});
