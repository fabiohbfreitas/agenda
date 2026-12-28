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

    const [saveResponse] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().includes('/me/availability') && res.request().method() === 'PUT',
      ),
      page.getByRole('button', { name: 'Save changes' }).click(),
    ]);
    expect(saveResponse.status()).toBe(200);
    const savedBody = (await saveResponse.json()) as { rules: Array<{ weekday: number }> };
    expect(savedBody.rules.some((r) => r.weekday === 6)).toBe(true);
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByRole('switch', { name: 'Toggle Saturday' })).toBeChecked();
  });
});
