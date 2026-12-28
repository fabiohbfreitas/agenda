import { expect, test } from '@playwright/test';

test.describe('Real-time slot updates (SSE)', () => {
  test('removes a slot in real time when another visitor books it', async ({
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

      // Guest opens /demo and sees available slots (SSE stream subscribed).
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

      // Another visitor books that slot via API; guestPage must update via SSE without reload.
      const bookRes = await request.post('/api/public/demo/bookings', {
        data: {
          startUtc: targetSlot,
          guestName: 'SSE Visitor',
          guestEmail: 'sse@example.com',
        },
      });
      expect(bookRes.status()).toBe(201);

      await expect(guestPage.getByText('Availability updated')).toBeVisible();
      await expect(slotButtons).toHaveCount(initialCount - 1);
    } finally {
      await hostContext.close();
      await guestContext.close();
    }
  });
});
