import { test, expect } from '@playwright/test';

test('desktop sidebar stays fixed while the content scrolls and navigation resets it', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 700 });
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: { id: '1', username: 'kasir', full_name: 'Kasir', role: 'CASHIER', business_id: '1' } } }));
  await page.route('**/api/v1/reports/dashboard*', route => route.fulfill({ json: { data: { orders_count_today: 2, active_orders_count: 1, ready_orders_count: 1, overdue_orders_count: 0 } } }));
  await page.route('**/api/v1/reports/overdue', route => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/orders*', route => route.fulfill({ json: { data: [] } }));
  await page.goto('/');
  const sidebar = page.locator('aside');
  const main = page.locator('main');
  await expect(sidebar).toBeVisible();
  const before = await sidebar.boundingBox();
  expect(before?.width).toBe(272);
  await main.evaluate(element => { const filler = document.createElement('div'); filler.style.height = '2000px'; element.appendChild(filler); element.scrollTop = 500; });
  expect(await main.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  expect((await sidebar.boundingBox())?.y).toBe(before?.y);
  await sidebar.getByRole('button', { name: 'Pesanan' }).click();
  await expect.poll(() => main.evaluate(element => element.scrollTop)).toBe(0);
  expect((await sidebar.boundingBox())?.width).toBe(272);
});

test('mobile menu closes with Escape', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.route('**/api/v1/auth/me', route => route.fulfill({ json: { data: { id: '1', username: 'kasir', full_name: 'Kasir', role: 'CASHIER', business_id: '1' } } }));
  await page.route('**/api/v1/reports/**', route => route.fulfill({ json: { data: {} } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Buka menu' }).click();
  await expect(page.getByRole('button', { name: 'Tutup menu' })).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Buka menu' })).toHaveAttribute('aria-expanded', 'false');
});
