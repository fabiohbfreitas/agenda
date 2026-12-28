import { expect, test } from '@playwright/test';

test.describe('Weekly availability', () => {
  test('edits and persists availability rules across reload', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page.getByLabel('Username or email')).toBeVisible();
    await page.getByLabel('Username or email').fill('demo');
    await page.getByLabel('Password', { exact: true }).fill('demo123');
    await page.getByRole('button', { name: 'Sign In' }).click();

    await expect(page).toHaveURL(/\/app/);
    await page.getByRole('link', { name: 'Availability' }).click();
    await expect(page.getByRole('heading', { name: 'Weekly availability' })).toBeVisible();

    await page.getByRole('button', { name: 'Add interval for Saturday' }).click();
    await page.getByRole('button', { name: 'Save availability' }).click();
    await expect(page.getByText('Availability saved.')).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('button', { name: 'Remove interval 6 for Saturday' }),
    ).toBeVisible();
  });
});
