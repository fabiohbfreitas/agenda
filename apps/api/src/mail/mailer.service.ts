import type { SupportedLocale } from '@agenda/contracts';
import { Injectable } from '@nestjs/common';
import { formatInTimeZone } from 'date-fns-tz';
import { enUS, ptBR } from 'date-fns/locale';
import nodemailer, { type Transporter } from 'nodemailer';

import { buildBookingIcs } from './ics.js';

export interface BookingEmailPayload {
  bookingId: string;
  startUtc: Date;
  endUtc: Date;
  hostName: string;
  hostEmail: string;
  hostTimezone: string;
  guestName: string;
  guestEmail: string;
  notes?: string | null;
  manageToken: string;
  locale?: SupportedLocale;
}

export interface MailerService {
  sendBookingConfirmation(payload: BookingEmailPayload): Promise<void>;
  sendBookingCancellation(payload: BookingEmailPayload): Promise<void>;
}

export const MAILER_SERVICE = Symbol('MAILER_SERVICE');

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatWhenHost(startUtc: Date, hostTimezone: string, locale: SupportedLocale): string {
  if (locale === 'pt-BR') {
    return formatInTimeZone(startUtc, hostTimezone, "EEE, d 'de' MMM 'de' yyyy 'às' HH:mm", {
      locale: ptBR,
    });
  }
  return formatInTimeZone(startUtc, hostTimezone, "EEE, MMM d, yyyy 'at' HH:mm", {
    locale: enUS,
  });
}

function parseSender(from: string): { name?: string; email: string } {
  const match = from.match(/^\s*"?([^"<]+?)"?\s*<([^>]+)>\s*$/);
  if (match && match[2]) {
    return { name: match[1]?.trim() || 'Agenda', email: match[2].trim() };
  }
  return { email: from.trim() };
}

interface OutgoingEmail {
  to: string[];
  subject: string;
  text: string;
  html: string;
  attachments?: Array<{
    filename: string;
    content: string;
    contentType: string;
  }>;
}

@Injectable()
export class SmtpMailerService implements MailerService {
  private readonly transporter: Transporter;
  private readonly from: string;
  private readonly webOrigin: string;
  private readonly brevoApiKey: string | undefined;

  constructor() {
    const host = process.env.SMTP_HOST ?? '127.0.0.1';
    const port = Number(process.env.SMTP_PORT ?? 1025);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    this.from = process.env.SMTP_FROM ?? 'Agenda <noreply@agenda.local>';
    this.webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:5173';
    this.brevoApiKey = process.env.BREVO_API_KEY?.trim() || undefined;

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
  }

  private async send(email: OutgoingEmail): Promise<void> {
    if (this.brevoApiKey) {
      const response = await fetch('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        headers: {
          'api-key': this.brevoApiKey,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: parseSender(this.from),
          to: email.to.map((address) => ({ email: address })),
          subject: email.subject,
          textContent: email.text,
          htmlContent: email.html,
          ...(email.attachments && email.attachments.length > 0
            ? {
                attachment: email.attachments.map((att) => ({
                  name: att.filename,
                  content: Buffer.from(att.content, 'utf8').toString('base64'),
                })),
              }
            : {}),
        }),
      });

      if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Brevo API error (${response.status}): ${body}`);
      }
      return;
    }

    await this.transporter.sendMail({
      from: this.from,
      to: email.to,
      subject: email.subject,
      text: email.text,
      html: email.html,
      ...(email.attachments ? { attachments: email.attachments } : {}),
    });
  }

  async sendBookingConfirmation(payload: BookingEmailPayload): Promise<void> {
    const locale: SupportedLocale = payload.locale === 'pt-BR' ? 'pt-BR' : 'en';
    const isPtBr = locale === 'pt-BR';
    const manageUrl = `${this.webOrigin}/booking/${payload.manageToken}`;
    const whenHost = formatWhenHost(payload.startUtc, payload.hostTimezone, locale);
    const icsContent = buildBookingIcs({
      bookingId: payload.bookingId,
      startUtc: payload.startUtc,
      endUtc: payload.endUtc,
      hostName: payload.hostName,
      hostEmail: payload.hostEmail,
      guestName: payload.guestName,
      guestEmail: payload.guestEmail,
      ...(payload.notes ? { notes: payload.notes } : {}),
      manageUrl,
      locale,
    });

    const subject = isPtBr
      ? `Confirmado: Agendamento com ${payload.hostName} (${whenHost})`
      : `Confirmed: Booking with ${payload.hostName} (${whenHost})`;
    const text = isPtBr
      ? [
          `Olá ${payload.guestName},`,
          '',
          `Seu agendamento com ${payload.hostName} está confirmado para ${whenHost} (${payload.hostTimezone}).`,
          ...(payload.notes ? ['', `Observações: ${payload.notes}`] : []),
          '',
          `Cancelar ou remarcar: ${manageUrl}`,
        ].join('\n')
      : [
          `Hi ${payload.guestName},`,
          '',
          `Your booking with ${payload.hostName} is confirmed for ${whenHost} (${payload.hostTimezone}).`,
          ...(payload.notes ? ['', `Notes: ${payload.notes}`] : []),
          '',
          `Cancel or reschedule: ${manageUrl}`,
        ].join('\n');

    const safeHostName = escapeHtml(payload.hostName);
    const safeNotes = payload.notes ? escapeHtml(payload.notes) : null;
    const safeManageUrl = escapeHtml(manageUrl);

    const html = isPtBr
      ? `
      <div style="font-family: system-ui, -apple-system, sans-serif; color: #18181b; line-height: 1.5;">
        <h2 style="margin: 0 0 12px;">Agendamento confirmado</h2>
        <p>Seu agendamento com <strong>${safeHostName}</strong> está confirmado para <strong>${whenHost}</strong> (${payload.hostTimezone}).</p>
        ${safeNotes ? `<p><strong>Observações:</strong> ${safeNotes}</p>` : ''}
        <p style="margin-top: 20px;">
          <a href="${safeManageUrl}" style="display:inline-block;padding:10px 16px;background:#18181b;color:#fff;text-decoration:none;border-radius:6px;">Gerenciar agendamento</a>
        </p>
      </div>
    `
      : `
      <div style="font-family: system-ui, -apple-system, sans-serif; color: #18181b; line-height: 1.5;">
        <h2 style="margin: 0 0 12px;">Booking confirmed</h2>
        <p>Your booking with <strong>${safeHostName}</strong> is confirmed for <strong>${whenHost}</strong> (${payload.hostTimezone}).</p>
        ${safeNotes ? `<p><strong>Notes:</strong> ${safeNotes}</p>` : ''}
        <p style="margin-top: 20px;">
          <a href="${safeManageUrl}" style="display:inline-block;padding:10px 16px;background:#18181b;color:#fff;text-decoration:none;border-radius:6px;">Manage booking</a>
        </p>
      </div>
    `;

    await this.send({
      to: [payload.guestEmail, payload.hostEmail],
      subject,
      text,
      html,
      attachments: [
        {
          filename: 'invite.ics',
          content: icsContent,
          contentType: 'text/calendar; charset=utf-8; method=PUBLISH',
        },
      ],
    });
  }

  async sendBookingCancellation(payload: BookingEmailPayload): Promise<void> {
    const locale: SupportedLocale = payload.locale === 'pt-BR' ? 'pt-BR' : 'en';
    const isPtBr = locale === 'pt-BR';
    const whenHost = formatWhenHost(payload.startUtc, payload.hostTimezone, locale);
    const subject = isPtBr
      ? `Cancelado: Agendamento com ${payload.hostName} (${whenHost})`
      : `Cancelled: Booking with ${payload.hostName} (${whenHost})`;
    const text = isPtBr
      ? [
          `Olá ${payload.guestName},`,
          '',
          `Seu agendamento com ${payload.hostName} marcado para ${whenHost} (${payload.hostTimezone}) foi cancelado.`,
        ].join('\n')
      : [
          `Hi ${payload.guestName},`,
          '',
          `Your booking with ${payload.hostName} scheduled for ${whenHost} (${payload.hostTimezone}) has been cancelled.`,
        ].join('\n');

    const safeHostName = escapeHtml(payload.hostName);
    const html = isPtBr
      ? `
      <div style="font-family: system-ui, -apple-system, sans-serif; color: #18181b; line-height: 1.5;">
        <h2 style="margin: 0 0 12px;">Agendamento cancelado</h2>
        <p>Seu agendamento com <strong>${safeHostName}</strong> marcado para <strong>${whenHost}</strong> (${payload.hostTimezone}) foi cancelado.</p>
      </div>
    `
      : `
      <div style="font-family: system-ui, -apple-system, sans-serif; color: #18181b; line-height: 1.5;">
        <h2 style="margin: 0 0 12px;">Booking cancelled</h2>
        <p>Your booking with <strong>${safeHostName}</strong> scheduled for <strong>${whenHost}</strong> (${payload.hostTimezone}) has been cancelled.</p>
      </div>
    `;

    await this.send({
      to: [payload.guestEmail, payload.hostEmail],
      subject,
      text,
      html,
    });
  }
}
