import { expect, test } from '@playwright/test';

test.describe('Settings page', () => {
  test('updates scheduling rules, persists across reload, and resets to defaults', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Get started' }).click();
    await expect(page.getByLabel('Username or email')).toBeVisible();
    await page.getByLabel('Username or email').fill('demo');
    await page.getByLabel('Password', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/app/);
    await expect(page.getByText('/demo')).toBeVisible();

    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Settings', exact: true })).toBeVisible();

    await page.getByLabel('Slot duration (minutes)').fill('45');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByLabel('Slot duration (minutes)')).toHaveValue('45');

    // Restore default duration without clobbering parallel holiday settings tests.
    await page.getByLabel('Slot duration (minutes)').fill('30');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Slot duration (minutes)')).toHaveValue('30');
  });
});
