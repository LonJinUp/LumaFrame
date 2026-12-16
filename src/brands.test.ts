import { describe, expect, it } from 'vitest';
import { detectBrand } from './brands';

describe('EXIF camera brand detection', () => {
  it('uses Make when Model does not include the brand', () => {
    expect(detectBrand('Canon', 'EOS R5')).toBe('canon');
    expect(detectBrand('RICOH IMAGING COMPANY, LTD.', 'GR III')).toBe('ricoh');
    expect(detectBrand('Hasselblad', 'X2D 100C')).toBe('hasselblad');
    expect(detectBrand('DJI', 'FC3582')).toBe('dji');
    expect(detectBrand('FUJIFILM', 'X-T5')).toBe('fujifilm');
    expect(detectBrand('NIKON CORPORATION', 'Z 8')).toBe('nikon');
    expect(detectBrand('SONY', 'ILCE-7M4')).toBe('sony');
  });
  it('falls back to known model names and leaves unsupported makes unmatched', () => {
    expect(detectBrand('', 'ILCE-7M4')).toBe('sony');
    expect(detectBrand('', 'LEICA Q3')).toBe('leica');
    expect(detectBrand('', 'LUMIX S5')).toBe('panasonic');
    expect(detectBrand('Unknown', 'Camera')).toBeUndefined();
  });
  it('gives the EXIF manufacturer priority over model guesses', () => {
    expect(detectBrand('Panasonic', 'Leica collaboration')).toBe('panasonic');
  });
});
