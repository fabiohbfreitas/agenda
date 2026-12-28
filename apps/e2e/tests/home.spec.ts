import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

test.describe('Home page', () => {
  test('loads and reports healthy API @smoke', async ({ page }) => {
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Book time in any timezone' })).toBeVisible();
    await expect(page.getByText('API status: ok')).toBeVisible();
  });

  test('has no accessibility violations', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('API status: ok')).toBeVisible();

    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations).toEqual([]);
  });

  test('switches language to pt-BR and persists across reload', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Book time in any timezone' })).toBeVisible();

    const languageSelect = page.locator('header').getByLabel('Language');
    await languageSelect
      .filter({ hasText: 'PT-BR' })
      .and(page.locator(':visible'))
      .selectOption('pt-BR');
    await expect(
      page.getByRole('heading', { name: 'Agende horários em qualquer fuso' }),
    ).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole('heading', { name: 'Agende horários em qualquer fuso' }),
    ).toBeVisible();
  });
});
