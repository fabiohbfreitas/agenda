import { expect, test } from '@playwright/test';

test.describe('Real-time slot updates (SSE)', () => {
  test('warns inside the open booking dialog and removes the slot in real time', async ({
    browser,
    request,
  }) => {
    const hostContext = await browser.newContext();
    const guestContext = await browser.newContext();
    const hostPage = await hostContext.newPage();
    const guestPage = await guestContext.newPage();

    try {
      // Ensure demo user exists with default availability.
      await hostPage.goto('/');
      await hostPage.getByRole('button', { name: 'Get started' }).click();
      await expect(hostPage.getByLabel('Username or email')).toBeVisible();
      await hostPage.getByLabel('Username or email').fill('demo');
      await hostPage.getByLabel('Password', { exact: true }).fill('demo123');
      await hostPage.getByRole('button', { name: 'Sign In' }).click();
      await expect(hostPage).toHaveURL(/\/app/);
      await expect(hostPage.getByText('/demo')).toBeVisible();

      // Guest opens /demo, switches to UTC so button labels are deterministic in any CI timezone,
      // selects tomorrow, and opens the booking dialog for a distinct slot.
      await guestPage.goto('/demo');
      await guestPage.getByLabel('Timezone').selectOption('UTC');

      const tomorrow = new Date(Date.now() + 86_400_000);
      const tomorrowStr = tomorrow.toISOString().slice(0, 10);
      const dayNumber = String(Number(tomorrowStr.slice(8, 10)));

      const dayButton = guestPage
        .locator('button[aria-label]')
        .filter({ hasText: new RegExp(`^${dayNumber}$`) })
        .first();
      await dayButton.click();

      const slotButtons = guestPage.getByRole('button', { name: /^\d{2}:\d{2}$/ });
      await expect(slotButtons.first()).toBeVisible();

      const slotsRes = await request.get(
        `/api/public/demo/slots?from=${tomorrowStr}&to=${tomorrowStr}`,
      );
      expect(slotsRes.status()).toBe(200);
      const slotsBody = (await slotsRes.json()) as { slots: Array<{ startUtc: string }> };
      const targetSlot = slotsBody.slots[4]?.startUtc;
      expect(targetSlot).toBeTruthy();

      const initialCount = await slotButtons.count();
      const targetTimeLabel = new Date(targetSlot ?? '').toLocaleTimeString('en-GB', {
        timeZone: 'UTC',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      await guestPage.getByRole('button', { name: targetTimeLabel, exact: true }).click();

      const dialog = guestPage.getByRole('dialog');
      await expect(dialog.getByRole('button', { name: 'Confirm booking' })).toBeVisible();

      // Another visitor books the exact same slot while the dialog is open.
      const bookRes = await request.post('/api/public/demo/bookings', {
        data: {
          startUtc: targetSlot,
          guestName: 'SSE Visitor',
          guestEmail: 'sse@example.com',
        },
      });
      expect(bookRes.status()).toBe(201);

      // Dialog immediately informs the user, disables inputs and replaces Confirm.
      await expect(
        dialog.getByText('This time slot is no longer available. Please choose another time.'),
      ).toBeVisible();
      await expect(dialog.getByLabel('Your name')).toBeDisabled();
      await expect(dialog.getByLabel('Email address')).toBeDisabled();
      await expect(dialog.getByLabel('Additional notes (optional)')).toBeDisabled();
      await dialog.getByRole('button', { name: 'Choose another time' }).click();
      await expect(dialog).toBeHidden();

      await expect(guestPage.getByText('Availability updated')).toBeVisible();
      await expect(slotButtons).toHaveCount(initialCount - 1);
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });
});
