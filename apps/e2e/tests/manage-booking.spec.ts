import { expect, test } from '@playwright/test';

test.describe('Manage booking flow', () => {
  test('reschedules and cancels a booking via its manage link', async ({ page, request }) => {
    // Ensure demo user and default availability exist.
    await page.goto('/');
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page.getByLabel('Username or email')).toBeVisible();
    await page.getByLabel('Username or email').fill('demo');
    await page.getByLabel('Password', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expect(page).toHaveURL(/\/app/);
    await expect(page.getByText('/demo')).toBeVisible();

    // Use tomorrow so the day always has a full set of slots regardless of the current UTC hour.
    const tomorrow = new Date(Date.now() + 86_400_000);
    const tomorrowStr = tomorrow.toISOString().slice(0, 10);
    const dayNumber = String(Number(tomorrowStr.slice(8, 10)));

    const slotsRes = await request.get(
      `/api/public/demo/slots?from=${tomorrowStr}&to=${tomorrowStr}`,
    );
    expect(slotsRes.status()).toBe(200);
    const slotsBody = (await slotsRes.json()) as { slots: Array<{ startUtc: string }> };
    const slotToBook = slotsBody.slots[2]?.startUtc;
    expect(slotToBook).toBeTruthy();

    const createRes = await request.post('/api/public/demo/bookings', {
      data: {
        startUtc: slotToBook,
        guestName: 'Manage Tester',
        guestEmail: 'manage@example.com',
        notes: 'Please reschedule me',
      },
    });
    expect(createRes.status()).toBe(201);
    const created = (await createRes.json()) as { manageToken: string };

    // Open manage page and reschedule to a different slot on tomorrow.
    await page.goto(`/booking/${created.manageToken}`);
    await expect(page.getByText('Confirmed')).toBeVisible();
    await expect(page.getByText('Please reschedule me')).toBeVisible();

    await page.getByRole('button', { name: 'Reschedule' }).click();
    await expect(page.getByRole('heading', { name: 'Choose a new time' })).toBeVisible();

    const dayButton = page
      .locator('button[aria-label]')
      .filter({ hasText: new RegExp(`^${dayNumber}$`) })
      .first();
    await dayButton.click();

    const slotButtons = page.getByRole('button', { name: /^\d{2}:\d{2}$/ });
    await expect(slotButtons.first()).toBeVisible();
    await slotButtons.last().click();
    await page.getByRole('button', { name: 'Confirm new time' }).click();
    await expect(page.getByText('Booking rescheduled.')).toBeVisible();

    // Cancel via confirmation dialog.
    await page.getByRole('button', { name: 'Cancel booking' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Cancel this booking?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirm cancellation' }).click();

    await expect(page.getByText('Booking cancelled.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Book a new time' })).toBeVisible();

    // Verify cancellation email arrived in Mailpit.
    const mailpitUrl = process.env.MAILPIT_URL ?? 'http://127.0.0.1:8026';
    const messagesRes = await request.get(`${mailpitUrl}/api/v1/messages`);
    expect(messagesRes.status()).toBe(200);
    const messagesBody = (await messagesRes.json()) as {
      messages: Array<{ Subject: string; To: Array<{ Address: string }> }>;
    };
    const hasCancelEmail = messagesBody.messages.some(
      (msg) =>
        msg.Subject.startsWith('Cancelled:') &&
        msg.To.some((recipient) => recipient.Address === 'manage@example.com'),
    );
    expect(hasCancelEmail).toBe(true);
  });
});
