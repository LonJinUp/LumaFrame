import { useEffect, useMemo, useRef, useState } from 'react';
import { Aperture, ArrowDownToLine, Check, ChevronRight, ImagePlus, Images, LoaderCircle, Plus, RotateCcw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { defaults, demoPhoto, disposePhoto, ensurePhoto, exportPhoto, layout, registerPhoto, type Photo, type Settings } from './engine';
import PhotoLibrary from './PhotoLibrary';
import { exportZip } from './batch';
import { droppedFiles } from './imports';
import PhotoPreview from './PhotoPreview';
import DeviceBodyControls from './DeviceBodyControls';
import { deviceFrameEnabled, deviceKey, type DeviceBody } from './deviceBody';
import CollageEditor from './CollageEditor';
import { collageDefaults, collageLayout, exportCollage } from './collage';
import { brands, detectBrand, type LogoChoice, type LogoStyle } from './brands';

const templates = [{ id: 'gallery', name: '画廊', subtitle: '左对齐参数与品牌标识' }, { id: 'classic', name: '经典', subtitle: '居中排列拍摄信息' }, { id: 'polaroid', name: '即影', subtitle: '加宽底部留白' }, { id: 'minimal', name: '纯粹', subtitle: '隐藏底部拍摄信息' }, { id: 'device', name: '设备相框', subtitle: '左侧模糊背景与拍摄设备，右侧完整原图' }] as const;
const visibleTemplates = templates.filter(template => deviceFrameEnabled || template.id !== 'device');

export default function App() {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [selected, setSelected] = useState('');
  const [selectedExportIds, setSelectedExportIds] = useState<Set<string>>(new Set());
  const selectedExportPhotos = useMemo(() => photos.filter(item => selectedExportIds.has(item.id) && !item.demo), [photos, selectedExportIds]);
  function togglePhoto(photo: Photo) { setSelected(photo.id); setSelectedExportIds(current => { const next = new Set(current); if (next.has(photo.id)) next.delete(photo.id); else next.add(photo.id); return next; }); }
  function toggleFolder(items: Photo[], checked: boolean) { setSelectedExportIds(current => { const next = new Set(current); for (const item of items) { if (checked && !item.demo) next.add(item.id); else next.delete(item.id); } return next; }); }
  const [settings, setSettings] = useState<Settings>(defaults);
  const [mode, setMode] = useState<'single' | 'collage'>('single');
  const [collage, setCollage] = useState(collageDefaults);
  const [collageSlot, setCollageSlot] = useState(0);
  const collagePhotos = useMemo(() => photos.filter(item => !item.demo), [photos]);
  function assignPhoto(index: number, id: string) {
    setPhotos(current => {
      const ordered = current.filter(item => !item.demo);
      const source = ordered.findIndex(item => item.id === id);
      if (source < 0 || index >= ordered.length) return current;
      [ordered[index], ordered[source]] = [ordered[source], ordered[index]];
      return ordered;
    });
  }
  const [tab, setTab] = useState<'frame' | 'watermark' | 'export'>('frame');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [message, setMessage] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const exportController = useRef<AbortController | null>(null);
  const [batchType, setBatchType] = useState<'zip' | 'individual'>('zip');
  const [exporting, setExporting] = useState(false);
  const [hydrated, setHydrated] = useState<Photo | null>(null);
  const previousPhotos = useRef<Photo[]>([]);
  useEffect(() => {
    for (const previous of previousPhotos.current) {
      if (!photos.some(item => item.id === previous.id)) disposePhoto(previous);
    }
    previousPhotos.current = photos;
  }, [photos]);
  const selectedPhoto = photos.find(item => item.id === selected) || photos[0];
  const photo = useMemo(() => hydrated && selectedPhoto && hydrated.id === selectedPhoto.id ? { ...selectedPhoto, image: hydrated.image, metadata: { ...hydrated.metadata, ...Object.fromEntries(Object.entries(selectedPhoto.metadata).filter(([, value]) => value !== '')) }, ready: true } : selectedPhoto, [hydrated, selectedPhoto]);
  useEffect(() => { let active = true; if (selectedPhoto) void ensurePhoto(selectedPhoto).then(result => { if (active) setHydrated(result); }).catch(() => {}); return () => { active = false; }; }, [selectedPhoto?.id]);
  const patch = <Key extends keyof Settings>(key: Key, value: Settings[Key]) => setSettings(current => ({ ...current, [key]: value }));
  useEffect(() => { let active = true; demoPhoto().then(demo => { if (active) setPhotos(current => current.length ? current : [demo]); }); return () => { active = false; }; }, []);
  async function importFiles(files: FileList | File[]) {
    if (busy) return;
    setBusy(true); setMessage('正在导入文件列表…');
    const supported = Array.from(files).filter(file => /\.(jpe?g|png)$/i.test(file.name));
    const imported = supported.map(file => registerPhoto(file, file.webkitRelativePath));
    if (imported.length) { setPhotos(current => [...current.filter(item => !item.demo), ...imported]); setSelected(imported[0].id); }
    setMessage(imported.length ? `已导入 ${imported.length} 张照片` : '未找到支持的照片，首版支持 JPEG 和 PNG'); setBusy(false);
  }
  async function save(all = false) {
    if (mode === 'collage') {
      if (busy || collagePhotos.length < collageLayout(collage).tiles.length) return;
      setBusy(true); setMessage('正在导出拼图…');
      try { setMessage(await exportCollage(collagePhotos, collage, settings) ? '拼图已导出' : '已取消导出'); }
      catch (error) { setMessage(`导出失败：${String(error)}`); }
      finally { setBusy(false); }
      return;
    }
    if (busy) return;
    if (all && !selectedExportPhotos.length) { setMessage('请先在左侧选择照片或文件夹，再批量导出'); return; }
    if (!photo) return;
    setBusy(true);
    if (all && batchType === 'zip') {
      const controller = new AbortController(); exportController.current = controller; setExporting(true);
      try { setMessage(await exportZip(selectedExportPhotos, settings, setMessage, controller.signal)); }
      catch (error) { setMessage(controller.signal.aborted ? '已取消批量导出' : `导出失败：${String(error)}`); }
      finally { setBusy(false); setExporting(false); exportController.current = null; }
      return;
    }
    const queue = all ? selectedExportPhotos : [photo];
    let count = 0;
    try {
      for (const item of queue) { setMessage(`正在导出 ${count + 1} / ${queue.length}…`); if (!await exportPhoto(item, settings)) break; count++; }
      setMessage(count ? `已导出 ${count} 张照片` : '已取消导出');
    } catch (error) { setMessage(`导出失败：${String(error)}`); }
    finally { setBusy(false); }
  }
  const modelKey = photo ? deviceKey(photo.metadata) : '';
  function setDeviceBody(body?: DeviceBody) {
    if (!modelKey) return;
    setSettings(current => {
      const deviceBodies = new Map(current.deviceBodies);
      if (body) deviceBodies.set(modelKey, body);
      else deviceBodies.delete(modelKey);
      return { ...current, deviceBodies };
    });
  }
  const dimensions = photo?.image.naturalWidth ? layout(photo.image.naturalWidth, photo.image.naturalHeight, settings) : null;
  return <div className={`app ${dragging ? 'dragging' : ''}`} onDragOver={event => { event.preventDefault(); if (event.dataTransfer.types.includes('Files')) setDragging(true); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }} onDrop={event => { event.preventDefault(); setDragging(false); if (!busy) void droppedFiles(event.dataTransfer).then(importFiles).catch(error => setMessage(`导入失败：${String(error)}`)); }}>
    <input ref={input} type="file" accept="image/jpeg,image/png,.jpg,.jpeg,.png" multiple hidden onChange={event => { if (event.target.files) void importFiles(event.target.files); event.target.value = ''; }} />
    <input ref={folderInput} type="file" aria-label="导入文件夹" webkitdirectory="" multiple hidden onChange={event => { if (event.target.files) void importFiles(event.target.files); event.target.value = ''; }}/>
    <header className="toolbar"><div className="brand"><div className="brand-icon"><img src="/brand/lumaframe-icon.png" alt="" width="30" height="30"/></div><strong>LumaFrame</strong></div><div className="toolbar-actions"><span className="local-badge">本地处理</span><button disabled={busy} onClick={() => input.current?.click()}><Plus size={16}/> 导入照片</button><button disabled={busy} onClick={() => folderInput.current?.click()}>导入文件夹</button><button className="primary" disabled={busy || (mode === 'collage' ? collagePhotos.length < collageLayout(collage).tiles.length : !photo)} onClick={() => void save()}>{busy ? <LoaderCircle size={16} className="spin"/> : <ArrowDownToLine size={16}/>} {mode === 'collage' ? '导出拼图' : '导出照片'}</button></div></header>
    <div className="workspace"><aside className="library"><div className="section-heading"><span><Images size={16}/> 照片库</span><small>{photos.filter(item => !item.demo).length}</small></div><p className="muted library-hint">JPEG / PNG</p><PhotoLibrary photos={photos} selectedIds={new Set(selectedExportPhotos.map(item => item.id))} busy={busy} onPreview={item => setSelected(item.id)} onTogglePhoto={togglePhoto} onToggleFolder={toggleFolder} onRemove={id => setPhotos(current => current.filter(item => item.id !== id))}/><button className="add-photo" disabled={busy} onClick={() => input.current?.click()}><ImagePlus size={21}/><span>添加照片</span><small>或拖入 JPEG / PNG</small></button><div className="library-bottom"><span>LumaFrame 0.1.1</span></div></aside>
    {mode === 'collage' ? <CollageEditor photos={collagePhotos} settings={collage} output={settings} busy={busy} message={message} activeSlot={collageSlot} onActiveSlot={setCollageSlot} onChange={setCollage} onOutput={value => setSettings(current => ({ ...current, ...value }))} onAssign={assignPhoto} onImport={() => input.current?.click()} onExport={() => void save()}/> : <>
    <main className="stage"><div className="stage-heading"><h1>{photo?.name || '照片预览'}</h1><span className="preview-tag">预览</span></div><div className="canvas-area">{photo ? <PhotoPreview key={photo.id} photo={photo} settings={settings}/> : <button className="empty" onClick={() => input.current?.click()}><ImagePlus size={40}/><h2>导入照片</h2><p>拖入照片，或点击选择文件</p></button>}</div><div className="stage-caption"><span>{photo?.demo ? '示例插画 · 拍摄参数为演示数据' : photo?.name || '尚未导入照片'}</span><span>{dimensions ? `${dimensions.width} × ${dimensions.height} px` : ''}</span></div><div className="metadata-strip"><Aperture size={18}/><span>{photo?.metadata.camera || '未记录相机型号'}</span><i/><span>{photo ? [photo.metadata.focal, photo.metadata.aperture, photo.metadata.shutter, photo.metadata.iso].filter(Boolean).join(' · ') || '未找到拍摄参数，可在右侧手动填写' : '导入后自动读取拍摄参数'}</span></div><footer className="stage-footer"><span role="status">{message || '就绪'}</span><span>原片不变</span></footer></main>
    <aside className="inspector"><div className="inspector-heading"><SlidersHorizontal size={16}/><strong>调整</strong><button aria-label="重置样式" title="重置样式" onClick={() => setSettings(current => ({ ...defaults, deviceBodies: current.deviceBodies }))}><RotateCcw size={14}/></button></div><div className="tabs" role="tablist">{([['frame', '相框'], ['watermark', '水印'], ['export', '导出']] as const).map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'active' : ''} onClick={() => setTab(id)}>{label}</button>)}</div><div className="inspector-content">
    {tab === 'frame' && <><div className="control-title">相框模板<span>{visibleTemplates.length} 种</span></div><div className="templates">{visibleTemplates.map(item => <button key={item.id} className={`template ${settings.template === item.id ? 'chosen' : ''}`} aria-pressed={settings.template === item.id} onClick={() => patch('template', item.id)}><div className={`template-art ${item.id}`}><div/>{item.id !== 'minimal' && <span/>}</div><span>{item.name}{settings.template === item.id && <Check size={12}/>}</span></button>)}</div><p className="template-description">{templates.find(item => item.id === settings.template)?.subtitle}</p>
    {deviceFrameEnabled && settings.template === 'device' && <DeviceBodyControls key={modelKey} model={photo?.metadata.camera.trim() || ''} body={settings.deviceBodies?.get(modelKey)} onChange={setDeviceBody}/>}
    {settings.template !== 'device' && <div className="control-group"><div className="control-title">留白宽度<span>{settings.border}%</span></div><input aria-label="留白宽度" type="range" min="0" max="15" step="0.5" value={settings.border} onChange={event => patch('border', Number(event.target.value))}/><div className="range-labels"><span>紧凑</span><span>宽阔</span></div></div>}<div className="control-group"><div className="control-title">{settings.template === 'device' ? '右侧底色' : '相框颜色'}</div><div className="swatches">{['#ffffff', '#f2f2f2', '#888888', '#222222'].map(color => <button key={color} title={color} aria-label={`相框颜色 ${color}`} className={settings.background === color ? 'active' : ''} style={{ background: color }} onClick={() => setSettings(current => ({ ...current, background: color, ink: color === '#222222' ? '#ffffff' : '#242424' }))}>{settings.background === color && <Check size={14} color={color === '#222222' ? 'white' : '#242424'}/>}</button>)}<label className="custom-color" title="自定义颜色"><Plus size={15}/><input aria-label="自定义相框颜色" type="color" value={settings.background} onChange={event => patch('background', event.target.value)}/></label></div></div><div className="control-group"><div className="control-title">画面信息</div><Toggle label="相机型号" checked={settings.showCamera} onChange={value => patch('showCamera', value)}/><Toggle label="拍摄参数" checked={settings.showParams} onChange={value => patch('showParams', value)}/><Toggle label="拍摄日期" checked={settings.showDate} onChange={value => patch('showDate', value)}/>{settings.template === 'minimal' && <p className="muted">纯粹模板隐藏底部信息，保留画内签名。</p>}</div><details><summary>编辑拍摄信息<ChevronRight size={14}/></summary>{photo && (['camera', 'lens', 'focal', 'aperture', 'shutter', 'iso', 'date'] as const).map((key, index) => <label className="field" key={key}><span>{['相机型号', '镜头', '焦距', '光圈', '快门', 'ISO', '日期'][index]}</span><input value={photo.metadata[key]} placeholder="未记录" onChange={event => setPhotos(current => current.map(item => item.id === photo.id ? { ...item, metadata: { ...item.metadata, [key]: event.target.value } } : item))}/></label>)}</details></>}
    {tab === 'watermark' && <CameraLogoControls photo={photo} settings={settings} onChange={value => setSettings(current => ({ ...current, ...value }))}/>}
    {tab === 'watermark' && <><div className="control-title">文字水印</div><p className="muted">设置签名文字、颜色和透明度。</p><Toggle label="显示文字水印" checked={settings.watermark} onChange={value => patch('watermark', value)}/><label className="field"><span>签名文字</span><input maxLength={100} value={settings.signature} onChange={event => patch('signature', event.target.value)} placeholder="输入名字或一句话"/></label><div className="control-group"><div className="control-title">不透明度<span>{settings.opacity}%</span></div><input aria-label="水印不透明度" type="range" min="10" max="100" value={settings.opacity} onChange={event => patch('opacity', Number(event.target.value))}/></div><label className="field"><span>文字颜色</span><input type="color" value={settings.ink} onChange={event => patch('ink', event.target.value)}/></label><p className="info-note">签名跟随模板排版：画廊右侧、经典与即影居中、纯粹{deviceFrameEnabled && '与设备相框'}位于画面右下角。</p></>}
    {tab === 'export' && <><div className="control-title">导出设置</div><label className="field"><span>图片格式</span><select value={settings.format} onChange={event => patch('format', event.target.value as Settings['format'])}><option value="jpg">JPEG · 适合分享</option><option value="png">PNG · 无损保存</option></select></label><label className="field"><span>导出尺寸（含相框）</span><select value={settings.maxSize} onChange={event => patch('maxSize', Number(event.target.value))}><option value="0">原始尺寸</option><option value="3840">长边 3840 px</option><option value="2048">长边 2048 px</option><option value="1080">长边 1080 px</option></select></label>{settings.format === 'jpg' && <div className="control-group"><div className="control-title">JPEG 质量<span>{settings.quality}%</span></div><input aria-label="JPEG 质量" type="range" min="50" max="100" value={settings.quality} onChange={event => patch('quality', Number(event.target.value))}/></div>}<button className="primary wide" disabled={!photo || busy} onClick={() => void save()}><ArrowDownToLine size={15}/>导出当前照片</button><label className="field"><span>批量导出方式</span><select value={batchType} onChange={event => setBatchType(event.target.value as typeof batchType)}><option value="zip">ZIP 压缩包（保留文件夹结构）</option><option value="individual">逐张保存</option></select></label><button className="wide" disabled={busy} onClick={() => void save(true)}>批量导出（{selectedExportPhotos.length} 张）</button>{exporting && <button className="wide" onClick={() => exportController.current?.abort()}>取消批量导出</button>}<p className="info-note">只导出左侧勾选的照片或文件夹。未选择时请先在左侧勾选。ZIP 保留文件夹结构，同名文件自动编号；损坏文件跳过并附失败清单。原片不变，导出不保留 EXIF / GPS。</p></>}
    </div><div className="inspector-bottom"><span className="status-dot"/> 实时预览</div></aside></>}</div>{dragging && <div className="drop-overlay"><ImagePlus size={48}/><h2>把照片放在这里</h2><p>JPEG / PNG · 自动读取拍摄信息</p></div>}</div>;
}

function CameraLogoControls({ photo, settings, onChange }: { photo?: Photo; settings: Settings; onChange: (value: Partial<Settings>) => void }) {
  const [error, setError] = useState('');
  const detected = photo ? brands.find(brand => brand.id === detectBrand(photo.metadata.make || '', photo.metadata.camera)) : undefined;
  async function upload(file?: File) {
    if (!file) return;
    if (!/\.(png|jpe?g)$/i.test(file.name)) { setError('请选择 PNG 或 JPEG 图片'); return; }
    try {
      const source = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file);
      });
      const image = new Image(); image.src = source; await image.decode();
      onChange({ customLogo: image, logoBrand: 'custom', showLogo: true }); setError('');
    } catch { setError('无法读取 Logo，请换一张图片'); }
  }
  return <section className="logo-controls">
    <div className="control-title">相机品牌 Logo</div>
    <Toggle label="显示相机 Logo" checked={settings.showLogo} onChange={showLogo => onChange({ showLogo })}/>
    <label className="field"><span>Logo 来源</span><select value={settings.logoBrand} onChange={event => onChange({ logoBrand: event.target.value as LogoChoice })}>
      <option value="auto">自动识别相机品牌</option>
      {brands.map(brand => <option key={brand.id} value={brand.id}>{brand.label}</option>)}
      <option value="custom">自定义图片 Logo</option>
    </select></label>
    {settings.logoBrand !== 'custom' && <label className="field"><span>Logo 配色</span><select value={settings.logoStyle} onChange={event => onChange({ logoStyle: event.target.value as LogoStyle })}><option value="original">品牌原色</option><option value="black">黑色版本</option><option value="white">白色版本</option></select></label>}
    {settings.logoBrand === 'auto' && <p className="muted">{detected ? `已识别：${detected.label}` : '未匹配到内置品牌，可手动选择或上传 Logo。'}</p>}
    <label className="field"><span>{settings.customLogo ? '替换自定义 Logo' : '上传自定义 Logo'}</span><input aria-label="上传自定义 Logo" type="file" accept="image/png,image/jpeg" onChange={event => { void upload(event.target.files?.[0]); event.target.value = ''; }}/></label>
    {settings.logoBrand === 'custom' && settings.customLogo && <img className="custom-logo-preview" src={settings.customLogo.src} alt="自定义 Logo 预览"/>}
    {error && <p role="alert">{error}</p>}
    <p className="muted">Logo 随相框排版并写入导出图片。可选择品牌原色或黑白版本；自定义图片保留原色，推荐透明 PNG。纯粹模板不显示品牌 Logo。</p>
  </section>;
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void }) {
  return <label className="toggle-row"><span>{label}</span><input type="checkbox" checked={checked} onChange={event => onChange(event.target.checked)}/><span className="switch"/></label>;
}
