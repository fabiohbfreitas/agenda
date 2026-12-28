import { expect, test } from '@playwright/test';

test.describe('Weekly availability', () => {
  test('edits and persists availability rules across reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Get started' }).click();

    await expect(page.getByLabel('Username or email')).toBeVisible();
    await page.getByLabel('Username or email').fill('demo');
    await page.getByLabel('Password', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/app/);
    await page.getByRole('link', { name: 'Availability', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Availability' })).toBeVisible();

    const saturdaySwitch = page.getByRole('switch', { name: 'Toggle Saturday' });
    await saturdaySwitch.click();
    await expect(saturdaySwitch).toBeChecked();

    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.getByText('Saved')).toBeVisible();

    await page.reload();
    await expect(page.getByRole('switch', { name: 'Toggle Saturday' })).toBeChecked();
  });
});
