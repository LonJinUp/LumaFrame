import { test, expect } from '@playwright/test';

test('starts the editor without runtime errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.stack || error.message));
  await page.goto('http://127.0.0.1:1420');
  await page.waitForTimeout(500);
  expect(errors).toEqual([]);
  await expect(page.locator('.photo-canvas')).toBeVisible();
});
