import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowDownToLine, ArrowUp, Check, ImagePlus, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { CanvasPreview } from './PhotoPreview';
import { collageDefaults, collageLayout, collageTemplates, defaultCrop, renderCollage, type CollageSettings, type CollageTemplateId } from './collage';
import type { Photo, Settings } from './engine';
import type { LogoStyle } from './brands';

type Props = {
  photos: Photo[];
  settings: CollageSettings;
  output: Settings;
  busy: boolean;
  message: string;
  activeSlot: number;
  onActiveSlot: (index: number) => void;
  onChange: (settings: CollageSettings) => void;
  onOutput: (value: Partial<Settings>) => void;
  onAssign: (index: number, id: string) => void;
  onImport: () => void;
  onExport: () => void;
};

export default function CollageEditor({ photos, settings, output, busy, message, activeSlot, onActiveSlot, onChange, onOutput, onAssign, onImport, onExport }: Props) {
  const [tab, setTab] = useState<'layout' | 'photos' | 'watermark' | 'export'>('layout');
  const dimensions = collageLayout(settings, photos);
  const template = collageTemplates.find(item => item.id === settings.template)!;
  const required = template.tiles.length;
  const filled = Math.min(photos.length, required);
  const current = photos[Math.min(activeSlot, Math.max(0, filled - 1))];
  const crop = current ? settings.crops[current.id] || defaultCrop : defaultCrop;
  const patch = <Key extends keyof CollageSettings>(key: Key, value: CollageSettings[Key]) => onChange({ ...settings, [key]: value });
  const patchCrop = (value: Partial<typeof crop>) => { if (current) patch('crops', { ...settings.crops, [current.id]: { ...crop, ...value } }); };
  const draw = useCallback((canvas: HTMLCanvasElement, limit: number) => renderCollage(canvas, photos, settings, limit), [photos, settings]);
  return <>
    <main className="stage collage-stage">
      <div className="stage-heading"><h1>{template.name} · 拼图预览</h1><span className="preview-tag">{filled} / {required} 张</span></div>
      <div className="canvas-area"><CanvasPreview dimensions={dimensions} draw={draw}/></div>
      <div className="stage-caption"><span>{filled < required ? `还需添加 ${required - filled} 张照片` : photos.length > required ? `使用照片库前 ${required} 张，可在「照片」中替换顺序` : '照片已填满，可调整布局或导出'}</span><span>{dimensions.width} × {dimensions.height} px</span></div>
      <footer className="stage-footer"><span role="status">{message || '就绪'}</span><span>原片不变</span></footer>
    </main>
    <aside className="inspector">
      <div className="inspector-heading"><SlidersHorizontal size={16}/><strong>拼图设置</strong><button aria-label="重置拼图设置" title="重置拼图设置" onClick={() => onChange({ ...collageDefaults, crops: {} })}><RotateCcw size={14}/></button></div>
      <div className="tabs" role="tablist" aria-label="拼图设置分类">{([['layout', '布局'], ['photos', '照片'], ['watermark', '水印'], ['export', '导出']] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}</div>
      <div className="inspector-content">
        {tab === 'layout' && <>
          <div className="control-title">摄影排版<span>4 套精选</span></div>
          <div className="templates collage-templates art-templates">{collageTemplates.slice(0, 4).map(item => <button key={item.id} aria-label={`${item.name}（${item.tiles.length}张）`} aria-pressed={settings.template === item.id} className={`template ${settings.template === item.id ? 'chosen' : ''}`} onClick={() => {
            onChange({ ...settings, template: item.id, aspect: 'aspect' in item ? item.aspect : '3:2', background: 'background' in item ? item.background : '#fff', ink: item.id === 'film-strip' ? '#e4dfd4' : '#242424', fit: 'contain', margin: item.id === 'film-strip' ? 6 : 5, gap: 1.5, radius: 0, footer: true }); onActiveSlot(0);
          }}>
            <TemplatePreview id={item.id} photos={photos}/>
            <span>{item.name}{settings.template === item.id ? <Check size={12}/> : <small>{item.tiles.length} 张</small>}</span>
            <p>{'description' in item ? item.description : ''}</p>
          </button>)}</div>
          <details className="basic-templates"><summary>基础拼接 · 10 种</summary><div className="templates collage-templates">{collageTemplates.slice(4).map(item => <button key={item.id} aria-label={`${item.name}（${item.tiles.length}张）`} className={`template ${settings.template === item.id ? 'chosen' : ''}`} onClick={() => { onChange({ ...settings, template: item.id, fit: 'cover', margin: 2, gap: 1, background: '#ffffff', ink: '#242424' }); onActiveSlot(0); }}><svg className="collage-template-art" viewBox="0 0 100 70" aria-hidden="true">{item.tiles.map((tile, index) => <rect key={index} x={3 + tile.column * 94 / item.columns} y={3 + tile.row * 64 / item.rows} width={tile.columns * 94 / item.columns - 2} height={tile.rows * 64 / item.rows - 2} fill={index === 0 ? '#666' : '#aaa'}/>)}</svg><span>{item.name}<small>{item.tiles.length} 张</small></span></button>)}</div></details>
          <p className="muted">精选模板默认完整保留照片构图，选择模板会应用对应的比例、留白和纸色。第一张照片作为主图。</p>
          <label className="field"><span>画布比例</span><select value={settings.aspect} onChange={event => patch('aspect', event.target.value)}>{['1:1', '4:3', '3:4', '3:2', '2:3', '16:9', '9:16'].map(ratio => <option key={ratio} value={ratio}>{ratio}</option>)}</select></label>
          <Range label="照片间距" value={settings.gap} max={4} step={0.25} suffix="%" onChange={value => patch('gap', value)}/>
          <Range label="画布边距" value={settings.margin} max={12} step={0.5} suffix="%" onChange={value => patch('margin', value)}/>
          <Range label="照片圆角" value={settings.radius} max={15} suffix="%" onChange={value => patch('radius', value)}/>
          <label className="field"><span>拼图背景颜色</span><input type="color" value={settings.background} onChange={event => patch('background', event.target.value)}/></label>
          <label className="field"><span>照片填充方式</span><select value={settings.fit} onChange={event => patch('fit', event.target.value as CollageSettings['fit'])}><option value="cover">铺满格子 · 裁切边缘</option><option value="contain">完整显示 · 允许留白</option></select></label>
        </>}
        {tab === 'photos' && <>
          <div className="control-title">照片顺序<span>{filled} / {required}</span></div>
          <p className="muted">选择照片可交换位置。点击照片库中的图片，可替换当前选中的格子。</p>
          <div className="collage-photo-list">{dimensions.tiles.map((_, index) => {
            const photo = photos[index];
            return <div key={index} className={`collage-slot ${activeSlot === index ? 'active' : ''}`}>
              <button className="slot-select" aria-label={`选择拼图位置 ${index + 1}`} disabled={!photo} onClick={() => onActiveSlot(index)}><span>{index + 1}</span>{photo ? <img src={photo.image.src} alt={photo.name}/> : <ImagePlus size={22}/>}</button>
              {photo ? <select aria-label={`拼图位置 ${index + 1} 的照片`} value={photo.id} onChange={event => { onAssign(index, event.target.value); onActiveSlot(index); }}>{photos.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select> : <button className="slot-import" onClick={onImport}>添加照片</button>}
              <div className="slot-order"><button aria-label={`照片 ${index + 1} 上移`} disabled={index === 0 || !photo} onClick={() => { onAssign(index - 1, photo.id); onActiveSlot(index - 1); }}><ArrowUp size={12}/></button><button aria-label={`照片 ${index + 1} 下移`} disabled={!photo || index >= filled - 1} onClick={() => { onAssign(index + 1, photo.id); onActiveSlot(index + 1); }}><ArrowDown size={12}/></button></div>
            </div>;
          })}</div>
          <button className="wide" disabled={busy} onClick={onImport}><ImagePlus size={15}/>添加照片</button>
          {current && <div className="control-group"><div className="control-title">当前照片裁切<span>{Math.min(activeSlot, filled - 1) + 1} 号</span></div><p className="muted">{current.name}</p><Range label="格内放大" value={crop.zoom} min={1} max={3} step={0.05} suffix="×" onChange={value => patchCrop({ zoom: value })}/><Range label="裁切水平位置" value={crop.horizontal} max={100} suffix="%" onChange={value => patchCrop({ horizontal: value })}/><Range label="裁切垂直位置" value={crop.vertical} max={100} suffix="%" onChange={value => patchCrop({ vertical: value })}/><button className="wide" onClick={() => patchCrop(defaultCrop)}>重置当前照片裁切</button></div>}
        </>}
        {tab === 'watermark' && <>
          <div className="control-title">拼图底栏</div>
          <Switch label="显示拼图底栏" checked={settings.footer} onChange={value => patch('footer', value)}/>
          <label className="field"><span>拼图标题</span><input maxLength={80} placeholder="例如：旅行记录" value={settings.title} onChange={event => onChange({ ...settings, title: event.target.value, footer: true })}/></label>
          <label className="field"><span>拼图签名</span><input maxLength={100} placeholder="摄影师名字或签名" value={settings.signature} onChange={event => onChange({ ...settings, signature: event.target.value, footer: true })}/></label>
          <label className="field"><span>底栏文字颜色</span><input type="color" value={settings.ink} onChange={event => patch('ink', event.target.value)}/></label>
          <Switch label="显示拼图品牌 Logo" checked={settings.showLogo} onChange={value => onChange({ ...settings, showLogo: value, footer: value || settings.footer })}/>
          <label className="field"><span>拼图 Logo 配色</span><select value={settings.logoStyle} onChange={event => patch('logoStyle', event.target.value as LogoStyle)}><option value="original">品牌原色</option><option value="black">黑色版本</option><option value="white">白色版本</option></select></label>
          <p className="info-note">品牌根据第一格照片的 EXIF 自动识别，未识别时不显示。底栏属于画布内部，导出比例保持不变。</p>
        </>}
        {tab === 'export' && <>
          <div className="control-title">导出拼图</div>
          <label className="field"><span>拼图导出长边</span><select value={settings.longEdge} onChange={event => patch('longEdge', Number(event.target.value))}>{[2048, 3000, 4000, 6000].map(size => <option key={size} value={size}>{size} px</option>)}</select></label>
          <label className="field"><span>图片格式</span><select value={output.format} onChange={event => onOutput({ format: event.target.value as Settings['format'] })}><option value="jpg">JPEG · 适合分享</option><option value="png">PNG · 无损保存</option></select></label>
          {output.format === 'jpg' && <Range label="JPEG 质量" value={output.quality} min={50} max={100} suffix="%" onChange={value => onOutput({ quality: value })}/>}
          <p className="info-note">导出尺寸：{dimensions.width} × {dimensions.height} px。使用原始照片合成，不受预览缩放影响。</p>
          <button className="primary wide" disabled={busy || filled < required} onClick={onExport}><ArrowDownToLine size={15}/>保存拼图</button>
          {filled < required && <p className="muted">当前模板需要 {required} 张照片，还差 {required - filled} 张。</p>}
        </>}
      </div>
      <div className="inspector-bottom"><span className="status-dot"/> 拼图预览实时更新</div>
    </aside>
  </>;
}

function Range({ label, value, min = 0, max, step = 1, suffix, onChange }: { label: string; value: number; min?: number; max: number; step?: number; suffix: string; onChange: (value: number) => void }) {
  return <div className="collage-range"><div className="control-title">{label}<span>{value}{suffix}</span></div><input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={event => onChange(Number(event.target.value))}/></div>;
}

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="toggle-row"><span>{label}</span><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)}/><span className="switch"/></label>;
}

function TemplatePreview({ id, photos }: { id: CollageTemplateId; photos: Photo[] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const template = collageTemplates.find(item => item.id === id)!;
    const settings = { ...collageDefaults, template: id, aspect: 'aspect' in template ? template.aspect : '3:2', background: 'background' in template ? template.background : '#fff', ink: id === 'film-strip' ? '#e4dfd4' : '#242424', margin: id === 'film-strip' ? 6 : 5 };
    if (ref.current) void renderCollage(ref.current, photos, settings, 440);
  }, [id, photos]);
  return <canvas ref={ref} className="art-template-preview" aria-label="使用当前照片的模板效果"/>;
}
