import type { Photo, Settings } from './engine';
import { deviceKey, type DeviceBody } from './deviceBody';

function drawFitted(
  context: CanvasRenderingContext2D, image: HTMLImageElement,
  x: number, y: number, width: number, height: number,
  fit: 'contain' | 'cover' = 'contain',
) {
  const chooseScale = fit === 'contain' ? Math.min : Math.max;
  const scale = chooseScale(width / image.naturalWidth, height / image.naturalHeight);
  const drawnWidth = image.naturalWidth * scale;
  const drawnHeight = image.naturalHeight * scale;
  context.drawImage(image, x + (width - drawnWidth) / 2, y + (height - drawnHeight) / 2, drawnWidth, drawnHeight);
}

const blurredPhotos = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

function blurredPanel(image: HTMLImageElement) {
  const cached = blurredPhotos.get(image);
  if (cached) return cached;

  // Blur a small copy so the effect is consistent at every export size, including in WebKit.
  const canvas = document.createElement('canvas');
  const scale = 192 / Math.max(image.naturalWidth / 2, image.naturalHeight);
  const width = canvas.width = Math.max(1, Math.round(image.naturalWidth / 2 * scale));
  const height = canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  context.fillStyle = '#25282c';
  context.fillRect(0, 0, width, height);
  drawFitted(context, image, 0, 0, width, height, 'cover');

  const pixels = context.getImageData(0, 0, width, height);
  const sigma = Math.max(0.5, Math.min(width, height) * 0.075);
  const radius = Math.ceil(sigma * 3);
  const weights = Array.from({ length: 2 * radius + 1 }, (_, index) =>
    Math.exp(-((index - radius) ** 2) / (2 * sigma ** 2)));
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const kernel = weights.map(weight => weight / total);
  const horizontal = new Float32Array(pixels.data.length);

  // Clamp the kernel to the sampled edges to avoid transparent seams.
  for (const vertical of [false, true]) {
    const input = vertical ? horizontal : pixels.data;
    const output = vertical ? pixels.data : horizontal;
    const stride = vertical ? width * 4 : 4;
    const last = (vertical ? height : width) - 1;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 4;
        const coordinate = vertical ? y : x;
        let red = 0;
        let green = 0;
        let blue = 0;
        for (let step = -radius; step <= radius; step++) {
          const sample = Math.max(0, Math.min(last, coordinate + step));
          const source = offset + (sample - coordinate) * stride;
          const weight = kernel[step + radius];
          red += input[source] * weight;
          green += input[source + 1] * weight;
          blue += input[source + 2] * weight;
        }
        output[offset] = red;
        output[offset + 1] = green;
        output[offset + 2] = blue;
      }
    }
  }
  context.putImageData(pixels, 0, 0);
  blurredPhotos.set(image, canvas);
  return canvas;
}

function rounded(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, radius: number) {
  context.beginPath();
  context.roundRect(x, y, width, height, radius);
}

function screen(context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number, radius: number) {
  context.save();
  rounded(context, x, y, width, height, radius);
  context.clip();
  context.fillStyle = '#07080a';
  context.fillRect(x, y, width, height);
  drawFitted(context, image, x, y, width, height);
  context.restore();
}

export function renderDeviceFrame(context: CanvasRenderingContext2D, { image, metadata }: Photo, settings: Settings, logo?: HTMLImageElement) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const half = width / 2;
  context.fillStyle = settings.background;
  context.fillRect(0, 0, width, height);
  drawFitted(context, image, half, 0, width - half, height);

  context.save();
  context.beginPath();
  context.rect(0, 0, half, height);
  context.clip();
  context.drawImage(blurredPanel(image), 0, 0, half, height);
  const shade = context.createLinearGradient(0, 0, 0, height);
  shade.addColorStop(0, '#10131926');
  shade.addColorStop(1, '#101319a6');
  context.fillStyle = shade;
  context.fillRect(0, 0, half, height);

  const model = settings.showCamera ? metadata.camera.trim() || metadata.make?.trim() || '' : '';
  const params = settings.showParams ? [metadata.focal, metadata.aperture, metadata.shutter, metadata.iso].filter(Boolean).join('  ·  ') : '';
  const date = settings.showDate ? metadata.date : '';
  const hasLogo = settings.showLogo && logo;
  const captionHeight = (hasLogo ? 25 : 0) + (model ? 24 : 0) + (params ? 19 : 0) + (date ? 17 : 0);
  const body = settings.deviceBodies?.get(deviceKey(metadata));
  const deviceWidth = 176;
  const deviceHeight = body ? deviceWidth * body.image.naturalHeight / body.image.naturalWidth : 0;
  const gap = body && captionHeight ? 16 : 0;
  const stackHeight = deviceHeight + gap + captionHeight;
  const drawBody = (asset: DeviceBody) => {
    const left = -deviceWidth / 2;
    const { x, y, w, h } = asset.screen;
    context.drawImage(asset.image, left, 0, deviceWidth, deviceHeight);
    screen(context, image, left + x * deviceWidth, y * deviceHeight, w * deviceWidth, h * deviceHeight, 0);
  };
  const scale = Math.min(half * 0.74 / 176, height * 0.78 / Math.max(1, stackHeight));
  context.translate(half / 2, (height - stackHeight * scale) / 2);
  context.scale(scale, scale);

  if (body) drawBody(body);

  let top = deviceHeight + gap;
  if (hasLogo) {
    const backing = settings.logoStyle === 'white' && settings.logoBrand !== 'custom' ? '#25262a' : '#ffffff';
    context.fillStyle = backing;
    rounded(context, -31, top, 62, 18, 4);
    context.fill();
    drawFitted(context, logo, -26, top + 2, 52, 14);
    top += 25;
  }
  context.fillStyle = '#fff';
  context.textAlign = 'center';
  context.textBaseline = 'top';
  for (const { value, font, lineHeight } of [
    { value: model, font: '600 17px', lineHeight: 24 },
    { value: params, font: '400 12px', lineHeight: 19 },
    { value: date, font: '400 11px', lineHeight: 17 },
  ]) {
    if (!value) continue;
    context.font = `${font} -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    context.fillText(value, 0, top, 208);
    top += lineHeight;
  }
  context.restore();

  if (settings.watermark && settings.signature) {
    const unit = Math.min(half, height) / 100;
    context.save();
    context.globalAlpha = settings.opacity / 100;
    context.fillStyle = settings.ink;
    context.textAlign = 'right';
    context.textBaseline = 'bottom';
    context.font = `400 ${3 * unit}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    context.fillText(settings.signature, width - 4 * unit, height - 4 * unit, half - 8 * unit);
    context.restore();
  }
}
