const sources = import.meta.glob('./assets/camera-logos/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const brands = [
  { id: 'canon', label: 'Canon · 佳能', files: ['Canon_Color.svg', 'Canon_Black.svg', 'Canon_White.svg'], pattern: /canon/i },
  { id: 'nikon', label: 'Nikon · 尼康', files: ['Nikon_Icon_Color.svg', 'Nikon_Black.svg', 'Nikon_White.svg'], pattern: /nikon/i },
  { id: 'sony', label: 'Sony · 索尼', files: ['SONY_Black.svg', 'SONY_Black.svg', 'SONY_White.svg'], pattern: /sony|\bilce[- ]|\bilca[- ]|\bdsc[- ]/i },
  { id: 'fujifilm', label: 'FUJIFILM · 富士', files: ['Fujifilm_Color.svg', 'Fujifilm_BLack.svg', 'Fujifilm_White.svg'], pattern: /fujifilm|fuji photo/i },
  { id: 'leica', label: 'Leica · 徕卡', files: ['Leica_Color.svg', 'Leica_Black.svg', 'Leica_White.svg'], pattern: /leica/i },
  { id: 'panasonic', label: 'Panasonic / LUMIX · 松下', files: ['panasonic_Color.svg', 'Lumix_Black.svg', 'Lumix_White.svg'], pattern: /panasonic|lumix/i },
  { id: 'ricoh', label: 'RICOH · 理光', files: ['Ricoh_Color.svg', 'Ricoh_Color.svg', 'Ricoh_Color.svg'], pattern: /ricoh/i },
  { id: 'hasselblad', label: 'Hasselblad · 哈苏', files: ['hasselblad-Black.svg', 'hasselblad-Black.svg', 'hasselblad-White.svg'], pattern: /hasselblad/i },
  { id: 'sigma', label: 'SIGMA · 适马', files: ['SIGMA_Black.svg', 'SIGMA_Black.svg', 'SIGMA_White.svg'], pattern: /sigma/i },
  { id: 'dji', label: 'DJI · 大疆', files: ['DJI_Black.svg', 'DJI_Black.svg', 'DJI_White.svg'], pattern: /dji|\bosmo\b/i },
  { id: 'gopro', label: 'GoPro', files: ['GoPro_Color.svg', 'GoPro_Black.svg', 'GoPro_White.svg'], pattern: /gopro/i },
  { id: 'insta360', label: 'Insta360 · 影石', files: ['Insta360_Black.svg', 'Insta360_Black.svg', 'Insta360_White.svg'], pattern: /insta360|arashi vision/i },
] as const;

export type BrandId = typeof brands[number]['id'];
export type LogoChoice = 'auto' | 'custom' | BrandId;
export type LogoStyle = 'original' | 'black' | 'white';

export function detectBrand(make: string, model: string): BrandId | undefined {
  return brands.find(brand => brand.pattern.test(make))?.id
    ?? brands.find(brand => brand.pattern.test(model))?.id;
}

const images = new Map<string, Promise<HTMLImageElement>>();

export function loadBrand(id: BrandId, style: LogoStyle): Promise<HTMLImageElement> {
  const key = `${id}:${style}`;
  const existing = images.get(key);
  if (existing) return existing;
  const loading = (async () => {
    const brand = brands.find(item => item.id === id);
    if (!brand) throw new Error('未找到相机 Logo');
    const file = brand.files[style === 'original' ? 0 : style === 'black' ? 1 : 2];
    const source = sources[`./assets/camera-logos/${file}`];
    if (!source) throw new Error(`缺少 Logo 文件：${file}`);
    const document = new DOMParser().parseFromString(source, 'image/svg+xml');
    const svg = document.documentElement;
    const box = svg.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
    if (box?.length === 4) { svg.setAttribute('width', String(box[2])); svg.setAttribute('height', String(box[3])); }
    if (id === 'ricoh' && style !== 'original') {
      const tint = document.createElementNS('http://www.w3.org/2000/svg', 'style');
      tint.textContent = `* { fill: ${style === 'white' ? '#ffffff' : '#000000'} !important; }`;
      svg.append(tint);
    }
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await image.decode();
    return image;
  })();
  images.set(key, loading);
  loading.catch(() => images.delete(key));
  return loading;
}
