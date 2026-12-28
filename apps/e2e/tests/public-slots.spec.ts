import { expect, test } from '@playwright/test';

test.describe('Public booking page', () => {
  test('displays host profile, switches timezone and lists available slots', async ({ page }) => {
    // Log in first so the demo user and default availability exist in the test database.
    await page.goto('/');
    await page.getByRole('button', { name: 'Get started' }).click();

    await expect(page.getByLabel('Username or email')).toBeVisible();
    await page.getByLabel('Username or email').fill('demo');
    await page.getByLabel('Password', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/app/);
    await page.getByRole('link', { name: 'View booking page' }).click();

    await expect(page).toHaveURL(/\/demo/);
    await expect(page.getByRole('heading', { name: 'Demo Professional' })).toBeVisible();
    await expect(page.getByText('30 min booking')).toBeVisible();

    await page.getByLabel('Timezone').selectOption('UTC');
    await expect(page.getByLabel('Timezone')).toHaveValue('UTC');

    const tomorrow = new Date(Date.now() + 86_400_000);
    const tomorrowDay = String(Number(tomorrow.toISOString().slice(8, 10)));
    await page
      .locator('button[aria-label]')
      .filter({ hasText: new RegExp(`^${tomorrowDay}$`) })
      .first()
      .click();

    await expect(page.getByRole('button', { name: /^\d{2}:\d{2}$/ }).first()).toBeVisible();
  });
});
