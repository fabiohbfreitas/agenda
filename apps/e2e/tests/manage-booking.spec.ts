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

    // Pick a free slot directly via API to stay independent from parallel booking tests.
    const from = new Date().toISOString().slice(0, 10);
    const to = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
    const slotsRes = await request.get(`/api/public/demo/slots?from=${from}&to=${to}`);
    expect(slotsRes.status()).toBe(200);
    const slotsBody = (await slotsRes.json()) as { slots: Array<{ startUtc: string }> };
    const slotToBook = slotsBody.slots[2]?.startUtc;
    const slotToReschedule = slotsBody.slots[3]?.startUtc;
    expect(slotToBook).toBeTruthy();
    expect(slotToReschedule).toBeTruthy();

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

    // Open manage page.
    await page.goto(`/booking/${created.manageToken}`);
    await expect(page.getByText('Confirmed')).toBeVisible();
    await expect(page.getByText('Please reschedule me')).toBeVisible();

    // Reschedule via API button flow in UI.
    await page.getByRole('button', { name: 'Reschedule' }).click();
    await expect(page.getByRole('heading', { name: 'Choose a new time' })).toBeVisible();
    const slotButtons = page.getByRole('button', { name: /^\d{2}:\d{2}$/ });
    await expect(slotButtons.first()).toBeVisible();
    // Use a distinct slot index so parallel booking.spec.ts never races on slot 0.
    await slotButtons.nth(3).click();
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
