import { detectBrand, loadBrand, type LogoStyle } from './brands';
import { saveCanvas, type Photo, type Settings } from './engine';

type Tile = { column: number; row: number; columns: number; rows: number };
const grid = (columns: number, rows: number): Tile[] => Array.from({ length: columns * rows }, (_, index) => ({ column: index % columns, row: Math.floor(index / columns), columns: 1, rows: 1 }));

export const collageTemplates = [
  { id: 'gallery-diptych', name: '画廊双联', columns: 2, rows: 1, tiles: grid(2, 1), description: '完整构图 · 错位留白', aspect: '3:2', background: '#faf9f6' },
  { id: 'narrative', name: '主图叙事', columns: 3, rows: 2, tiles: grid(3, 1), description: '一张主图 · 两个细节', aspect: '3:4', background: '#f7f6f2' },
  { id: 'film-strip', name: '胶片长卷', columns: 1, rows: 3, tiles: grid(1, 3), description: '连续影像 · 黑色片边', aspect: '2:3', background: '#171717' },
  { id: 'editorial', name: '杂志跨页', columns: 3, rows: 2, tiles: grid(3, 1), description: '跨页主图 · 非对称节奏', aspect: '3:2', background: '#f8f7f3' },
  { id: 'duo-horizontal', name: '左右双拼', columns: 2, rows: 1, tiles: grid(2, 1) },
  { id: 'duo-vertical', name: '上下双拼', columns: 1, rows: 2, tiles: grid(1, 2) },
  { id: 'trio-horizontal', name: '横向三联', columns: 3, rows: 1, tiles: grid(3, 1) },
  { id: 'trio-vertical', name: '纵向三联', columns: 1, rows: 3, tiles: grid(1, 3) },
  { id: 'grid-four', name: '四宫格', columns: 2, rows: 2, tiles: grid(2, 2) },
  { id: 'grid-six', name: '六宫格', columns: 3, rows: 2, tiles: grid(3, 2) },
  { id: 'grid-nine', name: '九宫格', columns: 3, rows: 3, tiles: grid(3, 3) },
  { id: 'hero-left', name: '左大右小', columns: 3, rows: 2, tiles: [{ column: 0, row: 0, columns: 2, rows: 2 }, { column: 2, row: 0, columns: 1, rows: 1 }, { column: 2, row: 1, columns: 1, rows: 1 }] },
  { id: 'hero-top', name: '上大下小', columns: 2, rows: 3, tiles: [{ column: 0, row: 0, columns: 2, rows: 2 }, { column: 0, row: 2, columns: 1, rows: 1 }, { column: 1, row: 2, columns: 1, rows: 1 }] },
  { id: 'story-six', name: '主图故事', columns: 3, rows: 3, tiles: [{ column: 0, row: 0, columns: 2, rows: 2 }, { column: 2, row: 0, columns: 1, rows: 1 }, { column: 2, row: 1, columns: 1, rows: 1 }, { column: 0, row: 2, columns: 1, rows: 1 }, { column: 1, row: 2, columns: 1, rows: 1 }, { column: 2, row: 2, columns: 1, rows: 1 }] },
] as const;

export type CollageTemplateId = typeof collageTemplates[number]['id'];
export type Crop = { zoom: number; horizontal: number; vertical: number };
export type CollageSettings = {
  template: CollageTemplateId;
  aspect: string;
  longEdge: number;
  gap: number;
  margin: number;
  radius: number;
  background: string;
  ink: string;
  fit: 'cover' | 'contain';
  footer: boolean;
  title: string;
  signature: string;
  showLogo: boolean;
  logoStyle: LogoStyle;
  crops: Record<string, Crop>;
};

export const collageDefaults: CollageSettings = { template: 'gallery-diptych', aspect: '3:2', longEdge: 3000, gap: 1.5, margin: 5, radius: 0, background: '#faf9f6', ink: '#242424', fit: 'contain', footer: true, title: '', signature: '', showLogo: false, logoStyle: 'original', crops: {} };
export const defaultCrop: Crop = { zoom: 1, horizontal: 50, vertical: 50 };

export function collageLayout(settings: CollageSettings, photos: Photo[] = []) {
  const template = collageTemplates.find(item => item.id === settings.template)!;
  const [horizontal, vertical] = settings.aspect.split(':').map(Number);
  const ratio = horizontal / vertical;
  const width = Math.round(ratio >= 1 ? settings.longEdge : settings.longEdge * ratio);
  const height = Math.round(ratio >= 1 ? settings.longEdge / ratio : settings.longEdge);
  const unit = Math.min(width, height) / 100;
  const margin = unit * settings.margin;
  const gap = unit * settings.gap;
  const footer = settings.footer ? unit * 12 : 0;
  const artistic = ['gallery-diptych', 'narrative', 'film-strip', 'editorial'].includes(settings.template);
  if (artistic) {
    const availableWidth = width - margin * 2;
    const availableHeight = height - margin * 2 - footer;
    const separation = Math.min(gap, availableWidth * 0.04, availableHeight * 0.04);
    const gapHorizontal = separation / availableWidth;
    const gapVertical = separation / availableHeight;
    let regions: number[][];
    switch (settings.template) {
      case 'gallery-diptych': regions = [[0, 0.02, 0.52 - gapHorizontal / 2, 0.83], [0.52 + gapHorizontal / 2, 0.17, 0.48 - gapHorizontal / 2, 0.83]]; break;
      case 'narrative': regions = [[0, 0, 1, 0.61 - gapVertical / 2], [0, 0.66 + gapVertical / 2, 0.58 - gapHorizontal / 2, 0.34 - gapVertical / 2], [0.65 + gapHorizontal / 2, 0.71 + gapVertical / 2, 0.35 - gapHorizontal / 2, 0.29 - gapVertical / 2]]; break;
      case 'film-strip': regions = [0, 1, 2].map(index => [0.07, index / 3 + gapVertical / 2, 0.86, 1 / 3 - gapVertical]); break;
      default: regions = [[0, 0, 0.62 - gapHorizontal / 2, 0.86], [0.68 + gapHorizontal / 2, 0.06, 0.32 - gapHorizontal / 2, 0.39 - gapVertical / 2], [0.72 + gapHorizontal / 2, 0.57 + gapVertical / 2, 0.28 - gapHorizontal / 2, 0.43 - gapVertical / 2]];
    }
    const tiles = regions.map(([left, top, regionWidth, regionHeight], index) => {
      const box = { left: margin + left * availableWidth, top: margin + top * availableHeight, width: regionWidth * availableWidth, height: regionHeight * availableHeight };
      const photo = photos[index];
      if (settings.fit !== 'contain' || !photo) return box;
      const ratio = Math.min(box.width / photo.image.naturalWidth, box.height / photo.image.naturalHeight);
      const imageWidth = photo.image.naturalWidth * ratio;
      const imageHeight = photo.image.naturalHeight * ratio;
      return { left: box.left + (box.width - imageWidth) / 2, top: box.top + (box.height - imageHeight) / 2, width: imageWidth, height: imageHeight };
    });
    return { width, height, margin, footer, tiles };
  }
  const cellWidth = (width - margin * 2 - gap * (template.columns - 1)) / template.columns;
  const cellHeight = (height - margin * 2 - footer - gap * (template.rows - 1)) / template.rows;
  return { width, height, margin, footer, tiles: template.tiles.map(tile => ({
    left: margin + tile.column * (cellWidth + gap),
    top: margin + tile.row * (cellHeight + gap),
    width: tile.columns * cellWidth + (tile.columns - 1) * gap,
    height: tile.rows * cellHeight + (tile.rows - 1) * gap,
  })) };
}

export function photoPlacement(image: { width: number; height: number }, tile: { width: number; height: number }, fit: 'cover' | 'contain', crop: Crop) {
  const ratio = (fit === 'cover' ? Math.max(tile.width / image.width, tile.height / image.height) : Math.min(tile.width / image.width, tile.height / image.height)) * crop.zoom;
  const width = image.width * ratio;
  const height = image.height * ratio;
  return { width, height, left: (tile.width - width) * crop.horizontal / 100, top: (tile.height - height) * crop.vertical / 100 };
}

const versions = new WeakMap<HTMLCanvasElement, number>();

export async function renderCollage(canvas: HTMLCanvasElement, photos: Photo[], settings: CollageSettings, limit = 1600) {
  const version = (versions.get(canvas) || 0) + 1;
  versions.set(canvas, version);
  const first = photos[0];
  const brand = first && settings.showLogo && settings.footer ? detectBrand(first.metadata.make || '', first.metadata.camera) : undefined;
  const logo = brand ? await loadBrand(brand, settings.logoStyle) : undefined;
  if (versions.get(canvas) !== version) return;
  const layout = collageLayout(settings, photos);
  const scale = Math.min(1, limit / Math.max(layout.width, layout.height));
  canvas.width = Math.max(1, Math.round(layout.width * scale));
  canvas.height = Math.max(1, Math.round(layout.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建拼图画布');
  context.scale(scale, scale);
  context.fillStyle = settings.background;
  context.fillRect(0, 0, layout.width, layout.height);
  layout.tiles.forEach((tile, index) => {
    context.save();
    context.beginPath();
    context.roundRect(tile.left, tile.top, tile.width, tile.height, Math.min(tile.width, tile.height) * settings.radius / 100);
    context.clip();
    const photo = photos[index];
    if (photo) {
      const placement = photoPlacement({ width: photo.image.naturalWidth, height: photo.image.naturalHeight }, tile, settings.fit, settings.crops[photo.id] || defaultCrop);
      context.drawImage(photo.image, tile.left + placement.left, tile.top + placement.top, placement.width, placement.height);
    } else {
      context.fillStyle = '#e3e3e3';
      context.fillRect(tile.left, tile.top, tile.width, tile.height);
      context.fillStyle = '#777777';
      context.textAlign = 'center'; context.textBaseline = 'middle';
      context.font = `${Math.min(tile.width, tile.height) * 0.08}px system-ui`;
      context.fillText(`${String(index + 1).padStart(2, '0')}`, tile.left + tile.width / 2, tile.top + tile.height / 2);
    }
    context.restore();
  });
  if (['gallery-diptych', 'narrative', 'film-strip', 'editorial'].includes(settings.template)) {
    const film = settings.template === 'film-strip';
    context.fillStyle = film ? '#d6c6a3' : settings.ink;
    context.globalAlpha = 0.6;
    context.textAlign = 'left'; context.textBaseline = 'top';
    context.font = `${widthForCaption(layout.width)}px ui-monospace, Menlo, monospace`;
    layout.tiles.forEach((tile, index) => {
      context.fillText(String(index + 1).padStart(2, '0'), tile.left, tile.top + tile.height + unitForCaption(layout.width));
      if (film) {
        const hole = layout.width * 0.007;
        for (let step = 0; step < 8; step++) {
          const position = tile.top + step * tile.height / 8;
          context.fillRect(layout.margin * 0.45, position, hole, hole * 1.5);
          context.fillRect(layout.width - layout.margin * 0.45 - hole, position, hole, hole * 1.5);
        }
      }
    });
    context.globalAlpha = 1;
  }
  if (settings.footer) {
    const middle = layout.height - layout.margin - layout.footer / 2;
    let left = layout.margin;
    if (logo) {
      const ratio = Math.min(layout.width * 0.12 / logo.naturalWidth, layout.footer * 0.6 / logo.naturalHeight);
      const width = logo.naturalWidth * ratio;
      const height = logo.naturalHeight * ratio;
      context.drawImage(logo, left, middle - height / 2, width, height);
      left += width + layout.width * 0.025;
    }
    context.fillStyle = settings.ink;
    context.textBaseline = 'middle';
    context.textAlign = 'left';
    const editorial = ['gallery-diptych', 'narrative', 'editorial'].includes(settings.template);
    context.font = editorial ? `${layout.width * 0.03}px Georgia, "Songti SC", serif` : `500 ${layout.width * 0.022}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    context.fillText(settings.title, left, middle, Math.max(1, layout.width * 0.55 - left));
    context.textAlign = 'right';
    context.font = `${layout.width * 0.017}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
    context.fillText(settings.signature, layout.width - layout.margin, middle, layout.width * 0.36);
  }
}

function widthForCaption(width: number) { return width * 0.009; }
function unitForCaption(width: number) { return width * 0.006; }

export async function exportCollage(photos: Photo[], collage: CollageSettings, output: Pick<Settings, 'format' | 'quality'>) {
  if (photos.length < collageLayout(collage).tiles.length) throw new Error('请填满所有拼图位置后再导出');
  const canvas = document.createElement('canvas');
  await renderCollage(canvas, photos, collage, collage.longEdge);
  return saveCanvas(canvas, `LumaFrame-拼图-${collage.template}.${output.format}`, output);
}
