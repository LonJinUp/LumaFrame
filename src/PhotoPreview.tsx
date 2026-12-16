import { useCallback, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { Maximize, Minus, Plus } from 'lucide-react';
import { ensurePhoto, layout, render, type Photo, type Settings } from './engine';
import { constrainView, fitScale, zoomAt, type Size, type View } from './viewport';

export default function PhotoPreview({ photo, settings }: { photo: Photo; settings: Settings }) {
  const [loaded, setLoaded] = useState<Photo | null>(photo.file ? null : photo);
  const [error, setError] = useState('');
  useEffect(() => { let active = true; void ensurePhoto(photo).then(result => { if (active) { setLoaded(result); setError(''); } }).catch(error => { if (active) setError(String(error)); }); return () => { active = false; }; }, [photo]);
  const dimensions = layout(loaded?.image.naturalWidth || 1, loaded?.image.naturalHeight || 1, settings);
  const draw = useCallback((canvas: HTMLCanvasElement, limit: number) => render(canvas, photo, settings, limit), [photo, settings]);
  if (error) return <p role="alert" className="load-error">无法读取照片：{error}</p>;
  if (!loaded) return <p className="load-error">正在加载照片…</p>;
  return <CanvasPreview dimensions={dimensions} draw={draw}/>;
}

export function CanvasPreview({ dimensions, draw }: { dimensions: Size; draw: (canvas: HTMLCanvasElement, limit: number) => Promise<void> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size>({ width: 0, height: 0 });
  const [view, setView] = useState<View>({ scale: 1, left: 0, top: 0, fit: true });
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ id: number; left: number; top: number; origin: View } | null>(null);
  const fitted = fitScale(dimensions, size);
  const current = view.fit ? { scale: fitted, left: 0, top: 0, fit: true } : constrainView(view, dimensions, size);
  const interaction = useRef({ current, size, dimensions, fitted });
  useLayoutEffect(() => { interaction.current = { current, size, dimensions, fitted }; });

  useLayoutEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(entries => {
      const box = entries[0].contentRect;
      setSize({ width: box.width, height: box.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const resolution = Math.min(8192, Math.max(1600, Math.ceil(Math.max(dimensions.width, dimensions.height) * current.scale * (window.devicePixelRatio || 1))));
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      if (canvas.current) void draw(canvas.current, resolution)
        .then(() => { if (active) setError(''); })
        .catch(error => { if (active) setError(String(error)); });
    }, 100);
    return () => { active = false; window.clearTimeout(timer); };
  }, [draw, resolution]);

  function zoom(scale: number, left = 0, top = 0) {
    const state = interaction.current;
    const bounded = Math.max(Math.min(0.05, state.fitted), Math.min(Math.max(8, state.fitted), scale));
    setView(constrainView(zoomAt(state.current, bounded, left, top), state.dimensions, state.size));
  }

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const box = element!.getBoundingClientRect();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? box.height : 1);
      const state = interaction.current;
      const scale = state.current.scale * Math.exp(-Math.max(-200, Math.min(200, delta)) * (event.ctrlKey ? 0.01 : 0.002));
      const bounded = Math.max(Math.min(0.05, state.fitted), Math.min(Math.max(8, state.fitted), scale));
      const next = constrainView(zoomAt(state.current, bounded, event.clientX - box.left - box.width / 2, event.clientY - box.top - box.height / 2), state.dimensions, state.size);
      interaction.current = { ...state, current: next };
      setView(next);
    }
    element.addEventListener('wheel', wheel, { passive: false });
    return () => element.removeEventListener('wheel', wheel);
  }, []);

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, left: event.clientX, top: event.clientY, origin: interaction.current.current };
    setDragging(true);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = drag.current;
    if (!start || start.id !== event.pointerId) return;
    const next = constrainView({ ...start.origin, fit: false, left: start.origin.left + event.clientX - start.left, top: start.origin.top + event.clientY - start.top }, interaction.current.dimensions, interaction.current.size);
    setView(next);
  }

  function stopDrag() { drag.current = null; setDragging(false); }
  function fit() { setView({ scale: 1, left: 0, top: 0, fit: true }); }

  return <div className="preview-editor">
    <div ref={viewport} className={`preview-viewport ${dragging ? 'is-dragging' : ''}`} role="region" aria-label="照片预览，滚轮缩放，拖动平移" tabIndex={0}
      onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={stopDrag} onPointerCancel={stopDrag} onLostPointerCapture={stopDrag} onDoubleClick={fit}
      onKeyDown={event => {
        if (event.key === '+' || event.key === '=') { event.preventDefault(); zoom(current.scale * 1.25); }
        else if (event.key === '-') { event.preventDefault(); zoom(current.scale / 1.25); }
        else if (event.key === '0') { event.preventDefault(); fit(); }
        else if (event.key === '1') { event.preventDefault(); zoom(1); }
        else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
          event.preventDefault();
          setView(constrainView({ ...current, fit: false, left: current.left + (event.key === 'ArrowLeft' ? -40 : event.key === 'ArrowRight' ? 40 : 0), top: current.top + (event.key === 'ArrowUp' ? -40 : event.key === 'ArrowDown' ? 40 : 0) }, dimensions, size));
        }
      }}>
      {error && <p role="alert" className="preview-error">预览失败：{error}</p>}
      <canvas ref={canvas} className="photo-canvas" aria-label="带相框与水印的照片预览" style={{ width: dimensions.width, height: dimensions.height, transform: `translate(-50%, -50%) translate(${current.left}px, ${current.top}px) scale(${current.scale})` }}/>
    </div>
    <div className="preview-tools" role="toolbar" aria-label="预览缩放工具">
      <span className="preview-help">滚轮缩放 · 拖动平移 · 双击适应</span>
      <div className="zoom-controls">
        <button aria-label="缩小预览" title="缩小 (-)" onClick={() => zoom(current.scale / 1.25)}><Minus size={14}/></button>
        <span className="zoom-percentage" aria-label="当前缩放比例">{Math.round(current.scale * 100)}%</span>
        <button aria-label="放大预览" title="放大 (+)" onClick={() => zoom(current.scale * 1.25)}><Plus size={14}/></button>
        <button aria-label="原始尺寸预览" title="原始尺寸 (1)" onClick={() => zoom(1)}>1:1</button>
        <button aria-label="适应窗口" title="适应窗口 (0)" aria-pressed={view.fit} onClick={fit}><Maximize size={13}/><span>适应</span></button>
      </div>
    </div>
  </div>;
}
