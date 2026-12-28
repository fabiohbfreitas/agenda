import { Injectable } from '@nestjs/common';
import { formatInTimeZone } from 'date-fns-tz';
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
}

export interface MailerService {
  sendBookingConfirmation(payload: BookingEmailPayload): Promise<void>;
  sendBookingCancellation(payload: BookingEmailPayload): Promise<void>;
}

export const MAILER_SERVICE = Symbol('MAILER_SERVICE');

@Injectable()
export class SmtpMailerService implements MailerService {
  private readonly transporter: Transporter;
  private readonly from: string;
  private readonly webOrigin: string;

  constructor() {
    const host = process.env.SMTP_HOST ?? '127.0.0.1';
    const port = Number(process.env.SMTP_PORT ?? 1025);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;

    this.from = process.env.SMTP_FROM ?? 'Agenda <noreply@agenda.local>';
    this.webOrigin = process.env.WEB_ORIGIN ?? 'http://localhost:5173';

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      ...(user && pass ? { auth: { user, pass } } : {}),
    });
  }

  async sendBookingConfirmation(payload: BookingEmailPayload): Promise<void> {
    const manageUrl = `${this.webOrigin}/booking/${payload.manageToken}`;
    const whenHost = formatInTimeZone(
      payload.startUtc,
      payload.hostTimezone,
      "EEE, MMM d, yyyy 'at' HH:mm",
    );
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
    });

    const subject = `Confirmed: Meeting with ${payload.hostName} (${whenHost})`;
    const text = [
      `Hi ${payload.guestName},`,
      '',
      `Your meeting with ${payload.hostName} is confirmed for ${whenHost} (${payload.hostTimezone}).`,
      ...(payload.notes ? ['', `Notes: ${payload.notes}`] : []),
      '',
      `Cancel or reschedule: ${manageUrl}`,
    ].join('\n');

    const html = `
      <div style="font-family: system-ui, -apple-system, sans-serif; color: #18181b; line-height: 1.5;">
        <h2 style="margin: 0 0 12px;">Booking confirmed</h2>
        <p>Your meeting with <strong>${payload.hostName}</strong> is confirmed for <strong>${whenHost}</strong> (${payload.hostTimezone}).</p>
        ${payload.notes ? `<p><strong>Notes:</strong> ${payload.notes}</p>` : ''}
        <p style="margin-top: 20px;">
          <a href="${manageUrl}" style="display:inline-block;padding:10px 16px;background:#18181b;color:#fff;text-decoration:none;border-radius:6px;">Manage booking</a>
        </p>
      </div>
    `;

    await this.transporter.sendMail({
      from: this.from,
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
    const whenHost = formatInTimeZone(
      payload.startUtc,
      payload.hostTimezone,
      "EEE, MMM d, yyyy 'at' HH:mm",
    );
    const subject = `Cancelled: Meeting with ${payload.hostName} (${whenHost})`;
    const text = [
      `Hi ${payload.guestName},`,
      '',
      `Your meeting with ${payload.hostName} scheduled for ${whenHost} (${payload.hostTimezone}) has been cancelled.`,
    ].join('\n');

    const html = `
      <div style="font-family: system-ui, -apple-system, sans-serif; color: #18181b; line-height: 1.5;">
        <h2 style="margin: 0 0 12px;">Booking cancelled</h2>
        <p>Your meeting with <strong>${payload.hostName}</strong> scheduled for <strong>${whenHost}</strong> (${payload.hostTimezone}) has been cancelled.</p>
      </div>
    `;

    await this.transporter.sendMail({
      from: this.from,
      to: [payload.guestEmail, payload.hostEmail],
      subject,
      text,
      html,
    });
  }
}
