import { describe, expect, it } from 'vitest';
import { constrainView, fitScale, zoomAt } from './viewport';

describe('photo viewport', () => {
  it('fits both portrait and landscape images into the available space', () => {
    expect(fitScale({ width: 2000, height: 1000 }, { width: 1048, height: 848 })).toBe(0.5);
    expect(fitScale({ width: 1000, height: 2000 }, { width: 1048, height: 848 })).toBe(0.4);
  });
  it('keeps the image point under the cursor fixed when zooming', () => {
    const previous = { scale: 0.5, left: 30, top: -20, fit: false };
    const next = zoomAt(previous, 2, 100, 60);
    expect((100 - next.left) / next.scale).toBe((100 - previous.left) / previous.scale);
    expect((60 - next.top) / next.scale).toBe((60 - previous.top) / previous.scale);
  });
  it('prevents dragging the image completely out of view', () => {
    const next = constrainView({ scale: 1, left: 9999, top: -9999, fit: false }, { width: 1000, height: 600 }, { width: 800, height: 500 });
    expect(next.left).toBe(852);
    expect(next.top).toBe(-502);
  });
});
