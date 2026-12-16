import { Zip, ZipPassThrough } from 'fflate';
import { canvasBlob, render, saveBlob, type Photo, type Settings } from './engine';

export function uniqueArchivePath(path: string, used: Set<string>) {
  const clean = path.split(/[\\/]/).filter(segment => segment && segment !== '.' && segment !== '..').map(segment => segment.replace(/[\x00-\x1f:*?"<>|]/g, '_')).join('/') || 'photo';
  const dot = clean.lastIndexOf('.');
  const base = dot > clean.lastIndexOf('/') ? clean.slice(0, dot) : clean;
  const extension = dot > clean.lastIndexOf('/') ? clean.slice(dot) : '';
  let candidate = clean; let index = 2;
  while (used.has(candidate.toLowerCase())) candidate = `${base} (${index++})${extension}`;
  used.add(candidate.toLowerCase()); return candidate;
}

export async function exportZip(photos: Photo[], settings: Settings, progress: (message: string) => void, signal: AbortSignal) {
  const parts: BlobPart[] = [];
  let failed: Error | null = null;
  const archive = new Zip((error, chunk) => { if (error) failed = error; else parts.push(new Uint8Array(chunk).buffer as ArrayBuffer); });
  const used = new Set<string>();
  const failures: string[] = [];
  let completed = 0;
  try {
    for (const photo of photos) {
      if (signal.aborted) throw new DOMException('已取消', 'AbortError');
      progress(`正在打包 ${completed + failures.length + 1} / ${photos.length}：${photo.name}`);
      const canvas = document.createElement('canvas');
      try {
        await render(canvas, photo, settings, settings.maxSize);
        const bytes = new Uint8Array(await (await canvasBlob(canvas, settings)).arrayBuffer());
        const original = photo.relativePath || photo.name;
        const path = uniqueArchivePath(`${original.replace(/\.[^.]+$/, '')}-lumaframe.${settings.format}`, used);
        const entry = new ZipPassThrough(path); archive.add(entry); entry.push(bytes, true); completed++;
      } catch (error) { failures.push(`${photo.relativePath || photo.name}: ${String(error)}`); }
      finally { canvas.width = 1; canvas.height = 1; }
      if (failed) throw failed;
      await new Promise(resolve => setTimeout(resolve, 0));
    }
    if (signal.aborted) throw new DOMException('已取消', 'AbortError');
    if (!completed) throw new Error('没有可导出的照片');
    if (failures.length) {
      const entry = new ZipPassThrough(uniqueArchivePath('导出失败清单.txt', used)); archive.add(entry); entry.push(new TextEncoder().encode(failures.join('\n')), true);
    }
    archive.end();
    if (failed) throw failed;
    progress('正在保存 ZIP…');
    const saved = await saveBlob(new Blob(parts, { type: 'application/zip' }), 'LumaFrame-批量导出.zip');
    return saved ? `已导出 ${completed} 张照片到 ZIP${failures.length ? `，${failures.length} 张失败，详见压缩包内清单` : ''}` : '已取消导出';
  } finally { archive.terminate(); }
}
