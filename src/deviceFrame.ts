import type { Metadata, Photo, Settings } from './engine';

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

function isPhone({ make = '', camera }: Metadata) {
  return /\b(?:apple|iphone|ipad|pixel|samsung|galaxy|xiaomi|redmi|huawei|honor|oneplus|oppo|vivo|realme|nothing|motorola|google|xperia)\b/i.test(`${make} ${camera}`);
}

function drawCamera(context: CanvasRenderingContext2D, image: HTMLImageElement, metadata: Metadata) {
  const centeredFinder = !/\b(?:x100\w*|x-pro\w*|x-e\d\w*|ilce-6\d+\w*|ricoh|dsc-rx\w*)\b/i.test(`${metadata.make ?? ''} ${metadata.camera}`);
  const finderX = centeredFinder ? 62 : 11;
  context.fillStyle = '#202227';
  rounded(context, finderX, 1, 44, 27, 8);
  context.fill();
  rounded(context, 139, 10, 24, 14, 3);
  context.fill();

  const body = context.createLinearGradient(0, 15, 0, 122);
  body.addColorStop(0, '#45474b');
  body.addColorStop(0.18, '#292a2f');
  body.addColorStop(1, '#121316');
  context.fillStyle = body;
  rounded(context, 1, 16, 174, 105, 13);
  context.fill();
  context.lineWidth = 1.2;
  context.strokeStyle = '#96989d';
  context.stroke();

  context.fillStyle = '#111215';
  rounded(context, finderX + 9, 6, 26, 12, 4);
  context.fill();
  context.fillStyle = '#62656c';
  rounded(context, finderX + 14, 9, 16, 5, 2);
  context.fill();

  context.fillStyle = '#08090b';
  rounded(context, 10, 28, 128, 83, 5);
  context.fill();
  screen(context, image, 13, 31, 122, 77, 3);

  context.strokeStyle = '#656970';
  for (const [x, y, radius] of [[151, 38, 3], [152, 71, 10], [152, 71, 3], [151, 99, 3]]) {
    context.beginPath();
    context.arc(x, y, radius, 0, 2 * Math.PI);
    context.stroke();
  }
}

function drawPhone(context: CanvasRenderingContext2D, image: HTMLImageElement, width: number, height: number) {
  context.fillStyle = '#1b1c20';
  rounded(context, 1, 1, width - 2, height - 2, 12);
  context.fill();
  context.strokeStyle = '#aaaeb6';
  context.lineWidth = 1.3;
  context.stroke();
  screen(context, image, 5, 5, width - 10, height - 10, 9);
  context.fillStyle = '#181a1f';
  context.beginPath();
  context.arc(width > height ? 10 : width / 2, width > height ? height / 2 : 10, 1.6, 0, 2 * Math.PI);
  context.fill();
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
  const phone = isPhone(metadata);
  const tall = width < height;
  const deviceWidth = phone ? (tall ? 87 : 176) : 176;
  const deviceHeight = phone ? (tall ? 176 : 87) : 122;
  const stackHeight = deviceHeight + (captionHeight ? 16 + captionHeight : 0);
  const scale = Math.min(half * 0.74 / 176, height * 0.78 / stackHeight);
  context.translate(half / 2, (height - stackHeight * scale) / 2);
  context.scale(scale, scale);

  context.save();
  context.translate(-deviceWidth / 2, 0);
  if (phone) drawPhone(context, image, deviceWidth, deviceHeight);
  else drawCamera(context, image, metadata);
  context.restore();

  let top = deviceHeight + 16;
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
