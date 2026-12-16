import { describe, expect, it } from 'vitest';
import { uniqueArchivePath } from './batch';

describe('archive paths', () => {
  it('keeps folders and prevents collisions including case differences', () => {
    const used = new Set<string>();
    expect(uniqueArchivePath('旅行/照片.png', used)).toBe('旅行/照片.png');
    expect(uniqueArchivePath('旅行/照片.png', used)).toBe('旅行/照片 (2).png');
    expect(uniqueArchivePath('A.JPG', used)).toBe('A.JPG');
    expect(uniqueArchivePath('a.jpg', used)).toBe('a (2).jpg');
    expect(uniqueArchivePath('../../folder/../test.png', used)).toBe('folder/test.png');
  });
});
