import { describe, expect, it } from 'vitest';
import { defaults, layout } from './engine';

describe('frame layout shared by preview and export', () => {
  it('adds the gallery border and caption without cropping the original', () => {
    expect(layout(6000, 4000, defaults)).toEqual({ border: 300, footer: 780, width: 6600, height: 5380 });
  });
  it('keeps the original dimensions for a borderless minimal frame', () => {
    expect(layout(4000, 6000, { ...defaults, template: 'minimal', border: 0 })).toEqual({ border: 0, footer: 0, width: 4000, height: 6000 });
  });
  it('reserves extra caption space for the polaroid signature', () => {
    expect(layout(2000, 3000, { ...defaults, template: 'polaroid' }).footer).toBe(440);
  });
});
