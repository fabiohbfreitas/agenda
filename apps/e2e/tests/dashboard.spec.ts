import { expect, test } from '@playwright/test';

test.describe('Host dashboard', () => {
  test('lists upcoming bookings, cancels one and shows it under Cancelled', async ({
    page,
    request,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page.getByLabel('Username or email')).toBeVisible();
    await page.getByLabel('Username or email').fill('demo');
    await page.getByLabel('Password', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/app/);
    await expect(page.getByText('/demo')).toBeVisible();

    // Seed a distinct upcoming booking for this test.
    const from = new Date().toISOString().slice(0, 10);
    const to = new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10);
    const slotsRes = await request.get(`/api/public/demo/slots?from=${from}&to=${to}`);
    expect(slotsRes.status()).toBe(200);
    const slotsBody = (await slotsRes.json()) as { slots: Array<{ startUtc: string }> };
    const slot = slotsBody.slots[5]?.startUtc;
    expect(slot).toBeTruthy();

    const createRes = await request.post('/api/public/demo/bookings', {
      data: {
        startUtc: slot,
        guestName: 'Dashboard Guest',
        guestEmail: 'dash@example.com',
        notes: 'Roadmap review',
      },
    });
    expect(createRes.status()).toBe(201);

    await page.reload();
    await expect(page.getByText('Dashboard Guest')).toBeVisible();
    await expect(page.getByText('Roadmap review')).toBeVisible();

    // Cancel via confirmation dialog.
    const bookingRow = page
      .locator('div')
      .filter({ hasText: 'Dashboard Guest' })
      .filter({ has: page.getByRole('button', { name: 'Cancel' }) })
      .last();
    await bookingRow.getByRole('button', { name: 'Cancel' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Cancel booking?' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirm cancellation' }).click();
    await expect(dialog).toBeHidden();

    // Switch to Cancelled tab and verify it moved.
    await page.getByRole('tab', { name: 'Cancelled' }).click();
    await expect(page.getByText('Dashboard Guest')).toBeVisible();
  });
});
