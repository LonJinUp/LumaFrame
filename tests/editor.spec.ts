import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { deviceFrameEnabled } from '../src/deviceBody';

test('imports a photo, adjusts the frame and exports the rendered image', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:1420');
  await expect(page.locator('canvas')).toHaveJSProperty('width', 1600);
  await expect(page.getByRole('button', { name: '设备相框', exact: true })).toHaveCount(deviceFrameEnabled ? 1 : 0);
  await page.screenshot({ path: join(tmpdir(), 'lumaframe-preview.png'), fullPage: true });
  const fixture = await page.locator('canvas').evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL().split(',')[1]);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'my-photo.png', mimeType: 'image/png', buffer: Buffer.from(fixture, 'base64') });
  await expect(page.getByRole('status')).toHaveText('已导入 1 张照片');
  await expect(page.locator('.photo-select img')).toHaveJSProperty('naturalWidth', 112);
  await expect(page.locator('.photo-item')).toHaveCount(1);
  await page.getByRole('button', { name: '纯粹', exact: true }).click();
  await page.getByRole('slider', { name: '留白宽度' }).fill('0');
  await page.getByRole('tab', { name: '水印' }).click();
  await page.getByLabel('签名文字').fill('My photograph');
  await page.getByRole('tab', { name: '导出' }).click();
  await page.getByLabel('图片格式').selectOption('png');
  const downloadEvent = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出当前照片', exact: true }).click();
  const download = await downloadEvent;
  expect(download.suggestedFilename()).toBe('my-photo-lumaframe.png');
  await download.saveAs(join(tmpdir(), 'lumaframe-export.png'));
  await expect(page.getByRole('status')).toHaveText('已导出 1 张照片');
  expect(errors).toEqual([]);
});

test('rejects unsupported files without losing the current photo', async ({ page }) => {
  await page.goto('http://127.0.0.1:1420');
  await expect(page.locator('canvas')).toHaveJSProperty('width', 1600);
  await page.locator('input[type=file]').first().setInputFiles({ name: 'photo.heic', mimeType: 'image/heic', buffer: Buffer.from('unsupported') });
  await expect(page.getByRole('status')).toContainText('首版支持 JPEG 和 PNG');
  await expect(page.locator('.photo-item')).toHaveCount(1);
});

test('device frame keeps the original ratio and exports the full photo beside the blurred copy', async ({ page }) => {
  test.skip(!deviceFrameEnabled, 'Device frame is temporarily hidden');
  await page.goto('http://127.0.0.1:1420');
  async function createPhoto(width: number, height: number) {
    const encoded = await page.evaluate(({ width, height }) => {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d')!;
      context.fillStyle = '#f00000';
      context.fillRect(0, 0, width, height / 2);
      context.fillStyle = '#0000f0';
      context.fillRect(0, height / 2, width, height / 2);
      return canvas.toDataURL().split(',')[1];
    }, { width, height });
    return Buffer.from(encoded, 'base64');
  }
  await page.locator('input[type=file]').first().setInputFiles([
    { name: 'landscape.png', mimeType: 'image/png', buffer: await createPhoto(600, 400) },
    { name: 'portrait.png', mimeType: 'image/png', buffer: await createPhoto(400, 600) },
  ]);
  await page.getByRole('button', { name: '设备相框', exact: true }).click();
  await expect(page.locator('canvas')).toHaveJSProperty('width', 600);
  await expect(page.locator('canvas')).toHaveJSProperty('height', 400);
  await page.getByText('编辑拍摄信息', { exact: true }).click();
  await page.getByRole('textbox', { name: '相机型号' }).fill('FUJIFILM X-T5');
  const body = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = 176;
    canvas.height = 122;
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#00ff00';
    context.fillRect(0, 0, 176, 122);
    return canvas.toDataURL().split(',')[1];
  });
  await page.getByLabel('导入机身背面照片').setInputFiles({ name: 'body.png', mimeType: 'image/png', buffer: Buffer.from(body, 'base64') });
  const bodyImage = page.getByAltText('FUJIFILM X-T5 机身照片');
  await expect(bodyImage).toHaveJSProperty('naturalWidth', 176);
  await page.getByRole('tab', { name: '导出' }).click();
  await page.getByLabel('图片格式').selectOption('png');

  const single = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出当前照片' }).click();
  const image = await readFile((await (await single).path())!);
  const { size, red, blue, margin, blurred, screen } = await page.evaluate(async source => {
    const photo = new Image();
    photo.src = `data:image/png;base64,${source}`;
    await photo.decode();
    const canvas = document.createElement('canvas');
    canvas.width = photo.width;
    canvas.height = photo.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(photo, 0, 0);
    const pixel = (x: number, y: number) => Array.from(context.getImageData(x, y, 1, 1).data).slice(0, 3);
    return { size: [photo.width, photo.height], red: pixel(599, 101), blue: pixel(599, 298), margin: pixel(450, 50), blurred: pixel(8, 200), screen: pixel(130, 137) };
  }, image.toString('base64'));
  expect(size).toEqual([600, 400]);
  expect(red).toEqual([240, 0, 0]);
  expect(blue).toEqual([0, 0, 240]);
  expect(margin).toEqual([255, 255, 255]);
  const [mixedRed, , mixedBlue] = blurred;
  expect(Math.min(mixedRed, mixedBlue)).toBeGreaterThan(35);
  expect(screen).toEqual([240, 0, 0]);

  await page.getByRole('button', { name: '全选' }).click();
  const batch = page.waitForEvent('download');
  await page.getByRole('button', { name: '批量导出（2 张）' }).click();
  const entries = unzipSync(await readFile((await (await batch).path())!));
  expect(Buffer.from(entries['landscape-lumaframe.png'])).toEqual(image);
  const portrait = Buffer.from(entries['portrait-lumaframe.png']);
  expect([portrait.readUInt32BE(16), portrait.readUInt32BE(20)]).toEqual([400, 600]);
});

test('renders camera logos and includes a custom logo in the exported PNG', async ({ page }) => {
  await page.goto('http://127.0.0.1:1420');
  await expect(page.locator('canvas')).toHaveJSProperty('width', 1600);
  const withLogo = await page.locator('canvas').evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL());
  await page.getByRole('tab', { name: '水印' }).click();
  await expect(page.getByText('已识别：FUJIFILM · 富士')).toBeVisible();
  await page.getByLabel('显示相机 Logo').uncheck();
  await expect.poll(() => page.locator('canvas').evaluate(canvas => (canvas as HTMLCanvasElement).toDataURL())).not.toBe(withLogo);
  const custom = await page.evaluate(() => {
    const canvas = document.createElement('canvas'); canvas.width = 120; canvas.height = 40;
    const context = canvas.getContext('2d')!; context.fillStyle = '#ff0000'; context.fillRect(0, 0, 120, 40);
    return canvas.toDataURL().split(',')[1];
  });
  await page.getByLabel('上传自定义 Logo', { exact: true }).setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from(custom, 'base64') });
  await expect(page.getByLabel('Logo 来源')).toHaveValue('custom');
  await expect(page.getByLabel('显示相机 Logo')).toBeChecked();
  await page.getByRole('tab', { name: '导出' }).click();
  await page.getByLabel('图片格式').selectOption('png');
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出当前照片', exact: true }).click();
  const file = await (await downloading).path();
  const encoded = (await readFile(file!)).toString('base64');
  const redPixels = await page.evaluate(async source => {
    const image = new Image(); image.src = `data:image/png;base64,${source}`; await image.decode();
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let count = 0;
    for (let offset = 0; offset < pixels.length; offset += 4) if (pixels[offset] > 250 && pixels[offset + 1] < 5 && pixels[offset + 2] < 5) count++;
    return count;
  }, encoded);
  expect(redPixels).toBeGreaterThan(100);
});

test('all repository SVG variants decode and remain exportable offline', async ({ page }) => {
  await page.goto('http://127.0.0.1:1420');
  await expect(page.locator('canvas')).toHaveJSProperty('width', 1600);
  const results = await page.evaluate(async () => {
    const modulePath = '/src/brands.ts';
    const { brands, loadBrand } = await import(modulePath);
    const results = [];
    for (const brand of brands) {
      for (const style of ['original', 'black', 'white']) {
        const image = await loadBrand(brand.id, style);
        const canvas = document.createElement('canvas'); canvas.width = 400; canvas.height = 200;
        const context = canvas.getContext('2d')!;
        context.drawImage(image, 0, 0, 400, 200);
        const pixels = context.getImageData(0, 0, 400, 200).data;
        let painted = false;
        for (let offset = 3; offset < pixels.length; offset += 4) if (pixels[offset]) { painted = true; break; }
        results.push({ id: brand.id, style, valid: image.naturalWidth > 0 && image.naturalHeight > 0 && painted && canvas.toDataURL().startsWith('data:image/png') });
      }
    }
    return results;
  });
  expect(results).toHaveLength(36);
  expect(results.filter(result => !result.valid)).toEqual([]);
  await page.getByRole('tab', { name: '水印' }).click();
  await page.getByLabel('Logo 来源').selectOption('canon');
  await page.getByLabel('Logo 配色').selectOption('white');
  await expect(page.getByRole('alert')).toHaveCount(0);
});
