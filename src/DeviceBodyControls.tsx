import { useRef, useState, type PointerEvent } from 'react';
import type { DeviceBody, ScreenArea } from './deviceBody';

type Props = {
  body?: DeviceBody;
  model: string;
  onChange: (body?: DeviceBody) => void;
};

const initialScreen = { x: 0.2, y: 0.25, w: 0.6, h: 0.5 };

export default function DeviceBodyControls({ body, model, onChange }: Props) {
  const [error, setError] = useState('');
  const [selection, setSelection] = useState<ScreenArea>();
  const origin = useRef<{ x: number; y: number } | undefined>(undefined);
  const uploadVersion = useRef(0);
  const screen = selection ?? body?.screen;

  async function upload(file?: File) {
    if (!file) return;
    const version = ++uploadVersion.current;
    setError('');
    try {
      const source = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const image = new Image();
      image.src = source;
      await image.decode();
      if (version === uploadVersion.current) onChange({ image, screen: initialScreen });
    } catch {
      if (version === uploadVersion.current) setError('无法读取机身照片，请选择 PNG 或 JPEG。');
    }
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (value: number) => Math.min(1, Math.max(0, value));
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  }

  function area(event: PointerEvent<HTMLDivElement>, start: { x: number; y: number }) {
    const end = point(event);
    return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(start.x - end.x), h: Math.abs(start.y - end.y) };
  }

  return <section className="control-group">
    <div className="control-title">真实机身</div>
    {model ? <label className="field"><span>{body ? '替换' : '导入'} {model} 机身背面照片</span>
      <input aria-label="导入机身背面照片" type="file" accept="image/png,image/jpeg" onChange={event => {
        void upload(event.target.files?.[0]);
        event.target.value = '';
      }}/>
    </label> : <p className="muted">照片没有型号。可先在「编辑拍摄信息」中填写。</p>}
    {model && !body && <p className="muted">此型号暂无机身照片。推荐使用正对屏幕的透明背景 PNG。</p>}
    {body && screen && <>
      <p className="muted">拖动框选屏幕区域。</p>
      <div className="device-body-screen" aria-label="框选设备屏幕"
        onPointerDown={event => {
          if (!event.isPrimary || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          origin.current = point(event);
        }}
        onPointerMove={event => { if (origin.current) setSelection(area(event, origin.current)); }}
        onPointerUp={event => {
          const start = origin.current;
          origin.current = undefined;
          setSelection(undefined);
          if (!start) return;
          const next = area(event, start);
          if (next.w >= 0.02 && next.h >= 0.02) onChange({ ...body, screen: next });
        }}
        onPointerCancel={() => { origin.current = undefined; setSelection(undefined); }}>
        <img src={body.image.src} alt={model + ' 机身照片'} draggable={false}/>
        <span style={{ left: screen.x * 100 + '%', top: screen.y * 100 + '%', width: screen.w * 100 + '%', height: screen.h * 100 + '%' }}/>
      </div>
      <button className="wide" onClick={() => { uploadVersion.current++; onChange(undefined); }}>移除机身照片</button>
    </>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
