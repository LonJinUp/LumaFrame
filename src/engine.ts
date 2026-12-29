import exifr from 'exifr';
import { invoke, isTauri } from '@tauri-apps/api/core';
import { detectBrand, loadBrand, type LogoChoice, type LogoStyle } from './brands';
import { renderDeviceFrame } from './deviceFrame';
import type { DeviceBody } from './deviceBody';

export type Metadata = { camera: string; make?: string; lens: string; focal: string; aperture: string; shutter: string; iso: string; date: string };
export type Photo = { id: string; name: string; image: HTMLImageElement; metadata: Metadata; demo?: boolean; file?: File; relativePath?: string; ready?: boolean };
export type Settings = { template: 'gallery' | 'classic' | 'polaroid' | 'minimal' | 'device'; border: number; background: string; ink: string; signature: string; showParams: boolean; showCamera: boolean; showDate: boolean; watermark: boolean; opacity: number; format: 'jpg' | 'png'; quality: number; maxSize: number; showLogo: boolean; logoBrand: LogoChoice; logoStyle: LogoStyle; customLogo?: HTMLImageElement; deviceBodies?: ReadonlyMap<string, DeviceBody> };
export const defaults: Settings = { template: 'gallery', border: 5, background: '#ffffff', ink: '#232625', signature: 'Every frame, a memory.', showParams: true, showCamera: true, showDate: false, watermark: true, opacity: 80, format: 'jpg', quality: 95, maxSize: 0, showLogo: true, logoBrand: 'auto', logoStyle: 'original' };

export function layout(width: number, height: number, settings: Settings) {
  if (settings.template === 'device') return { border: 0, footer: 0, width, height };
  const border = Math.round(width * settings.border / 100);
  const footer = settings.template === 'minimal' ? 0 : Math.round(width * (settings.template === 'polaroid' ? 0.22 : settings.template === 'classic' && settings.showLogo ? 0.17 : 0.13));
  return { border, footer, width: width + border * 2, height: height + border * 2 + footer };
}

export async function loadPhoto(file: File): Promise<Photo> {
  if (!/\.(jpe?g|png)$/i.test(file.name)) throw new Error(`${file.name}：首版支持 JPEG 和 PNG`);
  const url = URL.createObjectURL(file);
  const image = new Image();
  try { image.src = url; await image.decode(); } catch { URL.revokeObjectURL(url); throw new Error(`${file.name}：图片损坏或格式不受支持`); }
  const metadata: Metadata = { camera: '', lens: '', focal: '', aperture: '', shutter: '', iso: '', date: '' };
  if (isTauri()) {
    Object.assign(metadata, await invoke('read_metadata', { bytes: Array.from(new Uint8Array(await file.arrayBuffer())) }));
  } else {
    const tags = await exifr.parse(file).catch(() => null);
    if (tags) {
      metadata.camera = tags.Model || '';
      metadata.make = tags.Make || '';
      metadata.lens = tags.LensModel || '';
      metadata.focal = tags.FocalLength ? `${tags.FocalLength} mm` : '';
      metadata.aperture = tags.FNumber ? `f/${tags.FNumber}` : '';
      metadata.shutter = tags.ExposureTime ? (tags.ExposureTime < 1 ? `1/${Math.round(1 / tags.ExposureTime)} s` : `${tags.ExposureTime} s`) : '';
      metadata.iso = tags.ISO ? `ISO ${tags.ISO}` : '';
      metadata.date = tags.DateTimeOriginal instanceof Date ? tags.DateTimeOriginal.toLocaleDateString('zh-CN') : '';
    }
  }
  return { id: crypto.randomUUID(), name: file.name, image, metadata };
}

export function registerPhoto(file: File, relativePath = ''): Photo {
  return { id: crypto.randomUUID(), name: file.name, file, relativePath, image: new Image(), metadata: { camera: '', lens: '', focal: '', aperture: '', shutter: '', iso: '', date: '' } };
}

const loadingPhotos = new Map<string, Promise<Photo>>();
const decodedPhotos = new Map<string, Photo>();

export async function ensurePhoto(photo: Photo): Promise<Photo> {
  if (!photo.file || photo.ready) return photo;
  const withEdits = (loaded: Photo): Photo => ({
    ...photo,
    image: loaded.image,
    metadata: { ...loaded.metadata, ...Object.fromEntries(Object.entries(photo.metadata).filter(([, value]) => value !== '')) },
    ready: true,
  });
  const cached = decodedPhotos.get(photo.id);
  if (cached) { decodedPhotos.delete(photo.id); decodedPhotos.set(photo.id, cached); return withEdits(cached); }
  const pending = loadingPhotos.get(photo.id);
  if (pending) return withEdits(await pending);
  const loading = loadPhoto(photo.file).then(loaded => {
    decodedPhotos.set(photo.id, loaded);
    while (decodedPhotos.size > 3) {
      const oldest = decodedPhotos.keys().next().value!;
      const removed = decodedPhotos.get(oldest)!;
      URL.revokeObjectURL(removed.image.src);
      decodedPhotos.delete(oldest);
    }
    return loaded;
  }).finally(() => loadingPhotos.delete(photo.id));
  loadingPhotos.set(photo.id, loading);
  return withEdits(await loading);
}

export function disposePhoto(photo: Photo) {
  const cached = decodedPhotos.get(photo.id);
  if (cached) URL.revokeObjectURL(cached.image.src);
  decodedPhotos.delete(photo.id);
  if (photo.image.src) URL.revokeObjectURL(photo.image.src);
}

const renderVersions = new WeakMap<HTMLCanvasElement, number>();

export async function render(canvas: HTMLCanvasElement, photo: Photo, settings: Settings, limit = 1600) {
  const version = (renderVersions.get(canvas) || 0) + 1;
  renderVersions.set(canvas, version);
  photo = await ensurePhoto(photo);
  if (renderVersions.get(canvas) !== version) return;
  const brand = settings.logoBrand === 'auto' ? detectBrand(photo.metadata.make || '', photo.metadata.camera) : settings.logoBrand === 'custom' ? undefined : settings.logoBrand;
  const brandImage = settings.showLogo && settings.template !== 'minimal' && brand ? await loadBrand(brand, settings.logoStyle) : undefined;
  if (renderVersions.get(canvas) !== version) return;
  const original = layout(photo.image.naturalWidth, photo.image.naturalHeight, settings);
  const scale = limit > 0 ? Math.min(1, limit / Math.max(original.width, original.height)) : 1;
  canvas.width = Math.max(1, Math.round(original.width * scale));
  canvas.height = Math.max(1, Math.round(original.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建图像画布');
  if (settings.template === 'device') {
    context.scale(canvas.width / original.width, canvas.height / original.height);
    renderDeviceFrame(context, photo, settings, settings.logoBrand === 'custom' ? settings.customLogo : brandImage);
    return;
  }
  context.scale(scale, scale);
  context.fillStyle = settings.background;
  context.fillRect(0, 0, original.width, original.height);
  context.drawImage(photo.image, original.border, original.border);
  const unit = photo.image.naturalWidth / 100;
  const text = (value: string, left: number, top: number, size: number, weight = 400, maxWidth = photo.image.naturalWidth) => {
    context.fillStyle = settings.ink;
    context.font = `${weight} ${size * unit}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    context.fillText(value, left, top, maxWidth);
  };
  if (original.footer) {
    const left = original.border + unit * 1.5;
    const footerTop = original.border + photo.image.naturalHeight;
    const top = footerTop + original.footer * 0.4;
    const centered = settings.template === 'classic' || settings.template === 'polaroid';
    const custom = settings.logoBrand === 'custom' ? settings.customLogo : undefined;
    const logo = custom || brandImage;
    const hasLogo = settings.showLogo && Boolean(logo);
    const logoWidth = unit * 10;
    const logoHeight = unit * (centered ? 3 : 6);
    if (hasLogo) {
      const logoLeft = centered ? (original.width - logoWidth) / 2 : left;
      const logoTop = centered ? footerTop + unit * 1 : footerTop + (original.footer - logoHeight) / 2;
      if (logo) {
        const ratio = Math.min(logoWidth / logo.naturalWidth, logoHeight / logo.naturalHeight);
        const width = logo.naturalWidth * ratio;
        const height = logo.naturalHeight * ratio;
        context.drawImage(logo, logoLeft + (logoWidth - width) / 2, logoTop + (logoHeight - height) / 2, width, height);
      }
    }
    context.textAlign = centered ? 'center' : 'left';
    const anchor = centered ? original.width / 2 : left + (hasLogo ? unit * 13 : 0);
    const cameraTop = top + (hasLogo && centered ? unit * 2 : 0);
    if (settings.showCamera) text(photo.metadata.camera || '相机型号未记录', anchor, cameraTop, 2.6, 600, photo.image.naturalWidth * (centered ? 0.95 : 0.47));
    const details = [settings.showParams ? [photo.metadata.focal, photo.metadata.aperture, photo.metadata.shutter, photo.metadata.iso].filter(Boolean).join('   ·   ') : '', settings.showDate ? photo.metadata.date : ''].filter(Boolean).join('   /   ');
    text(details, anchor, cameraTop + unit * 3.4, 1.65, 400, photo.image.naturalWidth * (centered ? 0.95 : 0.8));
    if (settings.watermark && settings.signature) {
      context.globalAlpha = settings.opacity / 100;
      if (!centered) context.textAlign = 'right';
      text(settings.signature, centered ? anchor : original.width - left, cameraTop + (centered ? unit * 6.5 : 0), 1.7, 400, photo.image.naturalWidth * (centered ? 0.9 : 0.32));
      context.globalAlpha = 1;
    }
  } else if (settings.watermark && settings.signature) {
    context.globalAlpha = settings.opacity / 100;
    context.textAlign = 'right';
    text(settings.signature, original.width - original.border - unit * 3, original.height - original.border - unit * 3, 2.3, 500, photo.image.naturalWidth * 0.8);
    context.globalAlpha = 1;
  }
}

export async function exportPhoto(photo: Photo, settings: Settings) {
  const canvas = document.createElement('canvas');
  await render(canvas, photo, settings, settings.maxSize);
  const name = `${photo.name.replace(/\.[^.]+$/, '')}-lumaframe.${settings.format}`;
  return saveCanvas(canvas, name, settings);
}

export async function saveCanvas(canvas: HTMLCanvasElement, name: string, settings: Pick<Settings, 'format' | 'quality'>) {
  return saveBlob(await canvasBlob(canvas, settings), name);
}

export async function canvasBlob(canvas: HTMLCanvasElement, settings: Pick<Settings, 'format' | 'quality'>) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(result => result ? resolve(result) : reject(new Error('导出失败，图片可能超过可用内存')), settings.format === 'png' ? 'image/png' : 'image/jpeg', settings.quality / 100));
}

export async function saveBlob(blob: Blob, name: string) {
  if (isTauri()) return invoke<boolean>('save_image', { name, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  return true;
}

export async function demoPhoto(): Promise<Photo> {
  const canvas = document.createElement('canvas');
  canvas.width = 1600; canvas.height = 1100;
  const context = canvas.getContext('2d')!;
  const sky = context.createLinearGradient(0, 0, 0, 1100);
  sky.addColorStop(0, '#a6bbc0'); sky.addColorStop(0.6, '#eadac1'); sky.addColorStop(1, '#9daaa2');
  context.fillStyle = sky; context.fillRect(0, 0, 1600, 1100);
  context.fillStyle = '#f5e5c3'; context.beginPath(); context.arc(1100, 330, 65, 0, Math.PI * 2); context.fill();
  for (const [color, points] of [
    ['#859a99', [[0, 720], [240, 480], [390, 600], [650, 260], [850, 500], [1000, 420], [1260, 640], [1440, 470], [1600, 650]]],
    ['#536f70', [[0, 800], [200, 680], [400, 790], [720, 520], [940, 730], [1200, 600], [1600, 830]]],
    ['#264c4f', [[0, 930], [300, 800], [580, 910], [900, 780], [1200, 930], [1600, 730]]],
  ] as [string, number[][]][]) {
    context.fillStyle = color; context.beginPath(); context.moveTo(0, 1100);
    for (const point of points) context.lineTo(point[0], point[1]);
    context.lineTo(1600, 1100); context.fill();
  }
  const image = new Image(); image.src = canvas.toDataURL(); await image.decode();
  return { id: 'demo', name: '山间来信 · 示例插画.png', image, demo: true, metadata: { camera: 'FUJIFILM X-T5', lens: 'XF 23mm F1.4 R LM WR', focal: '23 mm', aperture: 'f/5.6', shutter: '1/250 s', iso: 'ISO 125', date: '2026/12/16' } };
}
