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

  it('sends confirmation email over Brevo HTTP API when BREVO_API_KEY is set', async () => {
    const previousKey = process.env.BREVO_API_KEY;
    const previousFrom = process.env.SMTP_FROM;
    process.env.BREVO_API_KEY = 'xkeysib-test-key';
    process.env.SMTP_FROM = 'Agenda <no-reply@example.com>';

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ messageId: 'msg-1' }), { status: 201 }));

    try {
      const service = new SmtpMailerService();
      await service.sendBookingConfirmation({ ...basePayload, locale: 'pt-BR' });

      expect(sendMailMock).not.toHaveBeenCalled();
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0] ?? [];
      expect(url).toBe('https://api.brevo.com/v3/smtp/email');
      const headers = (init?.headers ?? {}) as Record<string, string>;
      expect(headers['api-key']).toBe('xkeysib-test-key');

      const rawBody = typeof init?.body === 'string' ? init.body : '';
      const parsed = JSON.parse(rawBody) as {
        sender: { name: string; email: string };
        to: Array<{ email: string }>;
        subject: string;
        attachment: Array<{ name: string; content: string }>;
      };
      expect(parsed.sender).toEqual({ name: 'Agenda', email: 'no-reply@example.com' });
      expect(parsed.to).toEqual([{ email: 'maria@example.com' }, { email: 'demo@agenda.local' }]);
      expect(parsed.attachment[0]?.name).toBe('invite.ics');
      expect(Buffer.from(parsed.attachment[0]?.content ?? '', 'base64').toString('utf8')).toContain(
        'BEGIN:VCALENDAR',
      );
    } finally {
      fetchSpy.mockRestore();
      if (previousKey === undefined) delete process.env.BREVO_API_KEY;
      else process.env.BREVO_API_KEY = previousKey;
      if (previousFrom === undefined) delete process.env.SMTP_FROM;
      else process.env.SMTP_FROM = previousFrom;
    }
  });
});
