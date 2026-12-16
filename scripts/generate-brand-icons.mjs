import sharp from 'sharp';
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('public/brand', { recursive: true });
const symbol = await sharp('public/brand/lumaframe-original.jpeg')
  .extract({ left: 650, top: 450, width: 750, height: 750 })
  .resize(650, 650)
  .png().toBuffer();
const surface = await sharp({ create: { width: 824, height: 824, channels: 4, background: '#141414' } })
  .composite([{ input: symbol, left: 87, top: 87 }]).png().toBuffer();
const mask = Buffer.from('<svg width="824" height="824"><rect width="824" height="824" rx="184" fill="white"/></svg>');
const rounded = await sharp(surface).composite([{ input: mask, blend: 'dest-in' }]).png().toBuffer();
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#00000000' } })
  .composite([{ input: rounded, left: 100, top: 100 }]).png().toFile('public/brand/lumaframe-icon.png');
const windowsSurface = await sharp({ create: { width: 896, height: 896, channels: 4, background: '#141414' } })
  .composite([{ input: symbol, left: 123, top: 123 }, { input: Buffer.from('<svg width="896" height="896"><rect width="896" height="896" rx="176" fill="white"/></svg>'), blend: 'dest-in' }]).png().toBuffer();
await sharp({ create: { width: 1024, height: 1024, channels: 4, background: '#00000000' } })
  .composite([{ input: windowsSurface, left: 64, top: 64 }]).png().toFile('public/brand/lumaframe-windows.png');
await writeFile('public/brand/README.md', '原图完整保留。应用图标提取完整中心符号，保留符号周围留白；小尺寸图标省略原图文字。macOS 为透明外边距与圆角方形底板，Windows 使用稍大底板和独立 ICO。运行 node scripts/generate-brand-icons.mjs 后生成平台图标。\n');
