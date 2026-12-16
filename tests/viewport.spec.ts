import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('fits the full photo when resizing the window, including portrait images', async ({ page }) => {
  await page.goto('http://127.0.0.1:1420');
  await expect(page.locator('canvas')).toHaveJSProperty('width', 1600);
  let smallWidth = 0;
  for (const size of [{ width: 1000, height: 700 }, { width: 2200, height: 1400 }, { width: 1100, height: 750 }]) {
    await page.setViewportSize(size);
    await expect.poll(async () => page.locator('.photo-canvas').evaluate(canvas => {
      const image = canvas.getBoundingClientRect();
      const viewport = canvas.parentElement!.getBoundingClientRect();
      return image.left >= viewport.left + 23 && image.right <= viewport.right - 23 && image.top >= viewport.top + 23 && image.bottom <= viewport.bottom - 23;
    })).toBe(true);
    const box = await page.locator('.photo-canvas').boundingBox();
    if (size.width === 1000) smallWidth = box!.width;
    if (size.width === 2200) await expect.poll(async () => (await page.locator('.photo-canvas').boundingBox())!.width).toBeGreaterThan(smallWidth * 1.5);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight)).toBe(true);
  }
  const portrait = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 600; canvas.height = 1800;
    const context = canvas.getContext('2d')!; context.fillStyle = '#999'; context.fillRect(0, 0, 600, 1800);
    return canvas.toDataURL().split(',')[1];
  });
  await page.locator('input[type=file]').first().setInputFiles({ name: 'portrait.png', mimeType: 'image/png', buffer: Buffer.from(portrait, 'base64') });
  await expect(page.getByRole('status')).toHaveText('已导入 1 张照片');
  await expect.poll(() => page.locator('.photo-canvas').evaluate(canvas => {
    const image = canvas.getBoundingClientRect(); const viewport = canvas.parentElement!.getBoundingClientRect();
    return image.height <= viewport.height - 47 && image.width < image.height;
  })).toBe(true);
});

test('zooms with the wheel, pans by dragging, and resets to fit', async ({ page }) => {
  await page.goto('http://127.0.0.1:1420');
  const canvas = page.locator('.photo-canvas');
  await expect(canvas).toHaveJSProperty('width', 1600);
  const initial = (await canvas.boundingBox())!;
  const viewport = (await page.getByRole('region', { name: '照片预览，滚轮缩放，拖动平移' }).boundingBox())!;
  const center = { left: viewport.x + viewport.width / 2, top: viewport.y + viewport.height / 2 };
  await page.mouse.move(center.left, center.top);
  await page.mouse.wheel(0, -300);
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(initial.width * 1.2);
  const beforeDrag = (await canvas.boundingBox())!;
  await page.mouse.down();
  await page.mouse.move(center.left + 80, center.top + 50, { steps: 8 });
  await page.mouse.up();
  await expect.poll(async () => Math.round((await canvas.boundingBox())!.x - beforeDrag.x)).toBe(80);
  await page.getByRole('button', { name: '适应窗口', exact: true }).click();
  await expect.poll(async () => Math.round((await canvas.boundingBox())!.width)).toBe(Math.round(initial.width));
  await page.getByRole('button', { name: '原始尺寸预览' }).click();
  await expect(page.getByLabel('当前缩放比例')).toHaveText('100%');
  await page.mouse.dblclick(center.left, center.top);
  await expect(page.getByRole('button', { name: '适应窗口', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('preview zoom and pan do not change exported image pixels or dimensions', async ({ page }) => {
  await page.goto('http://127.0.0.1:1420');
  await expect(page.locator('canvas')).toHaveJSProperty('width', 1600);
  await page.getByRole('tab', { name: '导出' }).click();
  await page.getByLabel('图片格式').selectOption('png');
  async function download() {
    const pending = page.waitForEvent('download');
    await page.getByRole('button', { name: '导出当前照片', exact: true }).click();
    return readFile((await (await pending).path())!);
  }
  const before = await download();
  await page.getByRole('button', { name: '原始尺寸预览' }).click();
  const viewport = (await page.locator('.preview-viewport').boundingBox())!;
  await page.mouse.move(viewport.x + viewport.width / 2, viewport.y + viewport.height / 2);
  await page.mouse.down();
  await page.mouse.move(viewport.x + viewport.width / 2 + 60, viewport.y + viewport.height / 2 + 40);
  await page.mouse.up();
  const after = await download();
  expect(after.equals(before)).toBe(true);
  expect(after.readUInt32BE(16)).toBe(1760);
  expect(after.readUInt32BE(20)).toBe(1468);
});
