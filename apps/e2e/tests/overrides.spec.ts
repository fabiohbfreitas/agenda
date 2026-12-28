import { expect, test } from '@playwright/test';

test.describe('Date overrides and national holidays', () => {
  test('blocks a specific date and toggles Brazilian holidays', async ({ page, request }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page.getByLabel('Username or email')).toBeVisible();
    await page.getByLabel('Username or email').fill('demo');
    await page.getByLabel('Password', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/app/);
    await expect(page.getByText('/demo')).toBeVisible();

    await page.getByRole('link', { name: 'Overrides', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Date overrides' })).toBeVisible();

    // Toggle Brazilian national holidays ON.
    const holidaySwitch = page.getByRole('switch', { name: 'Block Brazilian national holidays' });
    await holidaySwitch.click();
    await expect(holidaySwitch).toBeChecked();

    // Block a far-future weekday so parallel booking tests are never affected.
    const targetDate = '2027-01-15';
    await page.getByLabel('Date').fill(targetDate);
    await page.getByLabel('Label (optional)').fill('Company offsite');
    await page.getByRole('button', { name: 'Add override' }).click();

    await expect(page.getByText('Company offsite')).toBeVisible();
    await expect(page.getByText(targetDate)).toBeVisible();

    // Confirm persistence across reload.
    await page.reload();
    await expect(
      page.getByRole('switch', { name: 'Block Brazilian national holidays' }),
    ).toBeChecked();
    await expect(page.getByText('Company offsite')).toBeVisible();

    // Verify public slots API returns zero slots for the blocked date.
    const slotsRes = await request.get(
      `/api/public/demo/slots?from=${targetDate}&to=${targetDate}`,
    );
    expect(slotsRes.status()).toBe(200);
    const body = (await slotsRes.json()) as { slots: unknown[] };
    expect(body.slots).toEqual([]);
  });
});
