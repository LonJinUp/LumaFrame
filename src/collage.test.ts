import { describe, expect, it } from 'vitest';
import { collageDefaults, collageLayout, collageTemplates, defaultCrop, photoPlacement } from './collage';

describe('collage layouts', () => {
  it('preserves actual portrait and landscape proportions in editorial layouts', () => {
    const photos = [
      { image: { naturalWidth: 1800, naturalHeight: 1200 } },
      { image: { naturalWidth: 800, naturalHeight: 1200 } },
      { image: { naturalWidth: 1600, naturalHeight: 900 } },
    ] as Parameters<typeof collageLayout>[1];
    for (const template of collageTemplates.slice(0, 4)) {
      const layout = collageLayout({ ...collageDefaults, template: template.id }, photos);
      layout.tiles.forEach((tile, index) => {
        const photo = photos![index];
        expect(tile.width / tile.height).toBeCloseTo(photo.image.naturalWidth / photo.image.naturalHeight, 8);
      });
    }
  });
  it('keeps every template inside the canvas without overlapping slots', () => {
    for (const template of collageTemplates) for (const aspect of ['1:1', '16:9', '9:16']) {
      const layout = collageLayout({ ...collageDefaults, template: template.id, aspect, margin: 8, gap: 4, footer: true });
      for (const tile of layout.tiles) {
        expect(tile.width).toBeGreaterThan(0); expect(tile.height).toBeGreaterThan(0);
        expect(tile.left + tile.width).toBeLessThanOrEqual(layout.width + 0.001);
        expect(tile.top + tile.height).toBeLessThanOrEqual(layout.height - layout.footer + 0.001);
      }
      for (let first = 0; first < layout.tiles.length; first++) for (let second = first + 1; second < layout.tiles.length; second++) {
        const left = layout.tiles[first]; const right = layout.tiles[second];
        expect(left.left + left.width <= right.left + 0.001 || right.left + right.width <= left.left + 0.001 || left.top + left.height <= right.top + 0.001 || right.top + right.height <= left.top + 0.001).toBe(true);
      }
    }
  });
  it('preserves the requested output aspect and crop alignment', () => {
    const layout = collageLayout({ ...collageDefaults, aspect: '3:4', longEdge: 4000 });
    expect([layout.width, layout.height]).toEqual([3000, 4000]);
    expect(photoPlacement({ width: 200, height: 100 }, { width: 100, height: 100 }, 'cover', defaultCrop)).toEqual({ width: 200, height: 100, left: -50, top: 0 });
    expect(photoPlacement({ width: 200, height: 100 }, { width: 100, height: 100 }, 'contain', defaultCrop)).toEqual({ width: 100, height: 50, left: 0, top: 25 });
  });
});
