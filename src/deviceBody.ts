import type { Metadata } from './engine';

export const deviceFrameEnabled = false;

export type ScreenArea = { x: number; y: number; w: number; h: number };
export type DeviceBody = { image: HTMLImageElement; screen: ScreenArea };

export function deviceKey({ camera, make }: Pick<Metadata, 'camera' | 'make'>) {
  const normalize = (value: string) => value.normalize('NFKC').toLowerCase().trim().replace(/\s+/g, ' ');
  const model = normalize(camera);
  const manufacturer = normalize(make ?? '');
  if (!model) return '';
  return manufacturer && !model.startsWith(manufacturer + ' ') && model !== manufacturer
    ? manufacturer + ' ' + model
    : model;
}
