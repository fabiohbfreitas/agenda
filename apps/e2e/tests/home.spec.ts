import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Home page', () => {
  test('loads and reports healthy API @smoke', async ({ page }) => {
    await page.goto('/');

    await expect(
      page.getByRole('heading', { name: 'Schedule meetings in any timezone' }),
    ).toBeVisible();
    await expect(page.getByText('API status: ok')).toBeVisible();
  });

  test('has no accessibility violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('API status: ok')).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });
});
