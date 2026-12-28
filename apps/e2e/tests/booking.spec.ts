import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Booking flow and visual checks', () => {
  test('books a slot via dialog, hides it, and rejects concurrent double-booking', async ({
    page,
    request,
  }) => {
    // Provision demo user and default availability via Keycloak login.
    await page.goto('/');
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page.getByLabel('Username or email')).toBeVisible();
    await page.getByLabel('Username or email').fill('demo');
    await page.getByLabel('Password', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/app/);
    await page.getByRole('link', { name: 'View booking page' }).click();
    await expect(page).toHaveURL(/\/demo/);

    // Select tomorrow in UTC so the day always has available slots regardless of CI timezone or overrides on today.
    await page.getByLabel('Timezone').selectOption('UTC');
    const tomorrow = new Date(Date.now() + 86_400_000);
    const tomorrowDay = String(Number(tomorrow.toISOString().slice(8, 10)));
    await page
      .locator('button[aria-label]')
      .filter({ hasText: new RegExp(`^${tomorrowDay}$`) })
      .first()
      .click();

    // Verify available slots render and capture visual snapshot + axe check.
    const slotButtons = page.getByRole('button', { name: /^\d{2}:\d{2}$/ });
    await expect(slotButtons.first()).toBeVisible();

    const publicAxe = await new AxeBuilder({ page }).analyze();
    expect(publicAxe.violations).toEqual([]);
    await page.screenshot({
      path: '../../artifacts/screenshots/booking-page.png',
      fullPage: true,
    });

    // Pick first available slot and confirm booking in Dialog modal.
    const chosenTime = (await slotButtons.first().innerText()).trim();
    await slotButtons.first().click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(
      dialog.getByRole('heading', { name: 'Book with Demo Professional' }),
    ).toBeVisible();

    const dialogAxe = await new AxeBuilder({ page }).include('[role="dialog"]').analyze();
    expect(dialogAxe.violations).toEqual([]);
    await page.screenshot({
      path: '../../artifacts/screenshots/booking-dialog.png',
      fullPage: true,
    });

    await dialog.getByLabel('Name').fill('Jane Doe');
    await dialog.getByLabel('Email').fill('jane@example.com');
    await dialog.getByLabel('Notes (optional)').fill('Quick intro call');
    await dialog.getByRole('button', { name: 'Confirm booking' }).click();

    await expect(dialog.getByRole('heading', { name: 'Booking confirmed' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Done' }).click();
    await expect(dialog).toBeHidden();

    // Confirm the booked slot disappears from the list.
    await expect(page.getByRole('button', { name: chosenTime, exact: true })).toHaveCount(0);

    // Verify confirmation email with invite.ics arrived in Mailpit.
    const mailpitUrl = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8026';
    const messagesRes = await request.get(`${mailpitUrl}/api/v1/messages`);
    expect(messagesRes.status()).toBe(200);
    const messagesBody = (await messagesRes.json()) as {
      messages: Array<{
        ID: string;
        Subject: string;
        To: Array<{ Address: string }>;
        Attachments: number;
      }>;
    };
    const janeEmail = messagesBody.messages.find((msg) =>
      msg.To.some((recipient) => recipient.Address === 'jane@example.com'),
    );
    expect(janeEmail).toBeTruthy();
    expect(janeEmail?.Attachments).toBeGreaterThanOrEqual(1);

    const detailRes = await request.get(`${mailpitUrl}/api/v1/message/${janeEmail?.ID}`);
    expect(detailRes.status()).toBe(200);
    const detail = (await detailRes.json()) as {
      Text: string;
      Attachments: Array<{ FileName: string }>;
    };
    expect(detail.Text).toContain('/booking/');
    expect(detail.Attachments.some((att) => att.FileName === 'invite.ics')).toBe(true);

    // Real Postgres concurrency test against the next available slot.
    const nextSlotRes = await request.get(
      `/api/public/demo/slots?from=${new Date().toISOString().slice(0, 10)}&to=${new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10)}`,
    );
    expect(nextSlotRes.status()).toBe(200);
    const nextSlotBody = (await nextSlotRes.json()) as { slots: Array<{ startUtc: string }> };
    const raceSlot = nextSlotBody.slots[0]?.startUtc;
    expect(raceSlot).toBeTruthy();

    const payload = {
      startUtc: raceSlot,
      guestName: 'Race Guest',
      guestEmail: 'race@example.com',
    };
    const [r1, r2] = await Promise.all([
      request.post('/api/public/demo/bookings', { data: payload }),
      request.post('/api/public/demo/bookings', { data: payload }),
    ]);
    expect([r1.status(), r2.status()].sort((a, b) => a - b)).toEqual([201, 409]);
  });
});
