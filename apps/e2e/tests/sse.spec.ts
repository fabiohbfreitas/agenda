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

      // Guest opens /demo, sees available slots, and opens the dialog for the target slot.
      await guestPage.goto('/demo');
      const slotButtons = guestPage.getByRole('button', { name: /^\d{2}:\d{2}$/ });
      await expect(slotButtons.first()).toBeVisible();

      const from = new Date().toISOString().slice(0, 10);
      const to = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
      const slotsRes = await request.get(`/api/public/demo/slots?from=${from}&to=${to}`);
      expect(slotsRes.status()).toBe(200);
      const slotsBody = (await slotsRes.json()) as { slots: Array<{ startUtc: string }> };
      const targetSlot = slotsBody.slots[4]?.startUtc;
      expect(targetSlot).toBeTruthy();

      const initialCount = await slotButtons.count();
      await slotButtons.nth(4).click();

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
        dialog.getByText(
          'This time slot was just booked by someone else. Please choose another time.',
        ),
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
