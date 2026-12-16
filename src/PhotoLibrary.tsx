import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Folder, Image as ImageIcon, Trash2 } from 'lucide-react';
import type { Photo } from './engine';

type Branch = { name: string; folders: Map<string, Branch>; photos: Photo[] };
export function buildTree(photos: Photo[]) {
  const root: Branch = { name: '', folders: new Map(), photos: [] };
  for (const photo of photos) {
    const parts = (photo.relativePath || photo.name).split('/'); parts.pop();
    let branch = root;
    for (const name of parts.filter(Boolean)) {
      if (!branch.folders.has(name)) branch.folders.set(name, { name, folders: new Map(), photos: [] });
      branch = branch.folders.get(name)!;
    }
    branch.photos.push(photo);
  }
  return root;
}

let thumbnailTasks = 0;
const thumbnailQueue: (() => void)[] = [];
async function thumbnail(file: File) {
  await new Promise<void>(resolve => { const start = () => { thumbnailTasks++; resolve(); }; if (thumbnailTasks < 2) start(); else thumbnailQueue.push(start); });
  try {
    const bitmap = await createImageBitmap(file);
    try {
      const canvas = document.createElement('canvas');
      const scale = Math.min(1, 112 / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale)); canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.7);
    } finally { bitmap.close(); }
  } finally { thumbnailTasks--; thumbnailQueue.shift()?.(); }
}

export default function PhotoLibrary({ photos, selectedIds, busy, onPreview, onTogglePhoto, onToggleFolder, onRemove }: { photos: Photo[]; selectedIds: Set<string>; busy: boolean; onPreview: (photo: Photo) => void; onTogglePhoto: (photo: Photo) => void; onToggleFolder: (photos: Photo[], checked: boolean) => void; onRemove: (id: string) => void }) {
  const [activePhoto, setActivePhoto] = useState<string>();
  return <><div className="selection-toolbar"><span>{selectedIds.size ? `已选择 ${selectedIds.size} 张` : '勾选照片或文件夹后批量导出'}</span><button onClick={() => onToggleFolder(photos, true)} disabled={busy}>全选</button><button onClick={() => onToggleFolder(photos, false)} disabled={busy || !selectedIds.size}>清空</button></div><div className="photo-list"><BranchView branch={buildTree(photos)} selectedIds={selectedIds} activePhoto={activePhoto} onActive={photo => { setActivePhoto(photo.id); onPreview(photo); }} busy={busy} onTogglePhoto={onTogglePhoto} onToggleFolder={onToggleFolder} onRemove={onRemove}/></div></>;
}

type BranchProps = { branch: Branch; selectedIds: Set<string>; activePhoto?: string; onActive: (photo: Photo) => void; busy: boolean; onTogglePhoto: (photo: Photo) => void; onToggleFolder: (photos: Photo[], checked: boolean) => void; onRemove: (id: string) => void };
function count(branch: Branch): number { return branch.photos.length + Array.from(branch.folders.values()).reduce((sum, child) => sum + count(child), 0); }
function flatten(branch: Branch): Photo[] { return [...branch.photos, ...Array.from(branch.folders.values()).flatMap(flatten)]; }
function BranchView(props: BranchProps) {
  return <>{Array.from(props.branch.folders.values()).map(branch => <FolderView {...props} branch={branch} key={branch.name}/>)}{props.branch.photos.map(photo => <PhotoRow {...props} photo={photo} key={photo.id}/>)}</>;
}
function FolderView(props: BranchProps) {
  const [open, setOpen] = useState(true);
  const contained = flatten(props.branch);
  const selected = contained.filter(photo => props.selectedIds.has(photo.id)).length;
  const checked = contained.length > 0 && selected === contained.length;
  const partial = selected > 0 && !checked;
  return <div className="library-folder"><button className={`folder-toggle ${checked ? 'selected' : ''}`} aria-expanded={open} onClick={() => setOpen(!open)}><ChevronRight size={13} style={{ transform: open ? 'rotate(90deg)' : undefined }}/><Folder size={14}/><span>{props.branch.name}</span><small>{selected ? `${selected} / ${contained.length}` : count(props.branch)}</small></button><input className="library-check folder-check" type="checkbox" aria-label={`选择文件夹 ${props.branch.name}`} checked={checked} ref={element => { if (element) element.indeterminate = partial; }} disabled={props.busy} onClick={event => event.stopPropagation()} onChange={event => props.onToggleFolder(contained, event.target.checked)}/>{open && <div className="folder-children"><BranchView {...props}/></div>}</div>;
}
function PhotoRow({ photo, selectedIds, activePhoto, busy, onActive, onTogglePhoto, onRemove }: Omit<BranchProps, 'branch' | 'onToggleFolder'> & { photo: Photo }) {
  const ref = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState(photo.demo ? photo.image.src : '');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!photo.file || !ref.current) return;
    let active = true; let started = false;
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting) || started) return;
      started = true; observer.disconnect();
      void thumbnail(photo.file!).then(source => { if (active) setSource(source); }).catch(() => { if (active) setFailed(true); });
    }, { root: ref.current.closest('.photo-list'), rootMargin: '100px' });
    observer.observe(ref.current);
    return () => { active = false; observer.disconnect(); };
  }, [photo.id, photo.file]);
  return <div ref={ref} className={`photo-item ${activePhoto === photo.id ? 'active-photo' : ''} ${selectedIds.has(photo.id) ? 'selected' : ''}`}><label className="photo-check-label"><input className="library-check" type="checkbox" aria-label={`选择照片 ${photo.name}`} checked={selectedIds.has(photo.id)} disabled={busy || photo.demo} onChange={() => onTogglePhoto(photo)}/></label><button className="photo-select" onClick={() => onActive(photo)}>{source ? <img src={source} alt="" loading="lazy"/> : <span className="thumbnail-placeholder"><ImageIcon size={20}/></span>}<span><strong title={photo.name}>{photo.name}</strong><small>{photo.demo ? '示例插画 · 参数为演示数据' : failed ? '无法读取图片' : photo.file ? `${(photo.file.size / 1024 / 1024).toFixed(1)} MB` : `${photo.image.naturalWidth} × ${photo.image.naturalHeight}`}</small></span></button><button className="remove" title="移除照片" aria-label={`移除 ${photo.name}`} disabled={busy} onClick={() => onRemove(photo.id)}><Trash2 size={13}/></button></div>;
}
