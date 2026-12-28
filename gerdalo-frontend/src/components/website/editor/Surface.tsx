import { useRef, useState, type PointerEvent } from 'react';
import { Box, Button, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { bounds, clamp, position, ratio, resize, type Area, type Layer } from '@/lib/editor';
import { productImageUrl } from '@/lib/product-format';
import { api } from './library';
import { Lettering } from './Lettering';

export function Art({ layer, onMissing }: { layer: Layer; onMissing?: (missing: boolean) => void }) {
  const crop = layer.crop;
  const w = crop ? 1 - crop.left - crop.right : 1;
  const h = crop ? 1 - crop.top - crop.bottom : 1;
  return <Box sx={{ width: '100%', height: '100%', overflow: 'hidden', transform: 'scale(' + (layer.flipX ? -1 : 1) + ',' + (layer.flipY ? -1 : 1) + ')' }}>
    {layer.kind === 'text' ? <Lettering layer={layer} onMissing={onMissing} /> :
      <Box component="img" src={layer.src} alt={layer.name} draggable={false} sx={{
        pointerEvents: 'none', width: 100 / w + '%', height: 100 / h + '%', display: 'block',
        transform: crop ? 'translate(' + (-crop.left * 100) + '%,' + (-crop.top * 100) + '%)' : undefined,
        ...(layer.kind === 'graphic' && layer.color ? { mask: 'url("' + layer.src + '") center / contain no-repeat', bgcolor: layer.color,
          objectPosition: '100vw 100vh' } : {}),
      }} />}
  </Box>;
}

type Point = { x: number; y: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const angle = (a: Point, b: Point) => Math.atan2(a.y - b.y, a.x - b.x) * 180 / Math.PI;
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const percent = (n: number) => n * 100 + '%';

export default function Surface({ area, layers, selected, select, update, src, grid, frameOnly, upload, zoom, hand, small, missing }: {
  area: Area; layers: Layer[]; selected?: string; select?: (id?: string) => void;
  update?: (l: Layer, start: boolean) => void; src?: string; grid?: boolean; frameOnly?: boolean;
  upload?: () => void; zoom?: number; hand?: boolean; small?: boolean; missing?: (value: boolean) => void;
}) {
  const t = useTranslations('common.editor');
  const box = useRef<HTMLDivElement>(null);
  const points = useRef(new Map<number, Point>());
  const gesture = useRef<{ layer?: Layer; start: Point[]; mode: string; moved: boolean; offset: Point } | null>(null);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [imageRatio, setRatio] = useState(1);
  const [broken, setBroken] = useState(false);
  const [drag, setDrag] = useState(false);
  const frame = !frameOnly && area.frame;
  const size = frame ? imageRatio : ratio(area);
  const url = src?.startsWith('/images/') ? src : productImageUrl(src ?? null, api);
  function down(e: PointerEvent<HTMLDivElement>) {
    if (!select || !box.current || e.button !== 0) return;
    const target = (e.target as HTMLElement).closest<HTMLElement>('[data-layer]');
    const layer = layers.find(l => l.id === target?.dataset.layer);
    if (!hand && !points.current.size) select(layer?.id);
    if (!hand && (!layer || layer.locked) && !gesture.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const mode = hand ? 'hand' : (e.target as HTMLElement).dataset.handle ?? 'move';
    gesture.current = { layer: gesture.current?.layer ?? layer, start: [...points.current.values()], mode,
      moved: gesture.current?.moved ?? false, offset };
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const g = gesture.current;
    if (!g || !points.current.has(e.pointerId) || !box.current) return;
    points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const [a, b] = [...points.current.values()];
    const [p, q] = g.start;
    const now = b ? middle(a, b) : a;
    const start = q ? middle(p, q) : p;
    const dx = now.x - start.x, dy = now.y - start.y;
    if (g.mode === 'hand') {
      setOffset({ x: g.offset.x + dx, y: g.offset.y + dy });
      return;
    }
    const l = g.layer;
    if (!l || !update) return;
    const r = box.current.getBoundingClientRect();
    const center = { x: r.left + l.x * r.width, y: r.top + l.y * r.height };
    let next = { ...l, x: l.x + dx / r.width, y: l.y + dy / r.height };
    if (b && q) {
      next = resize(next, distance(a, b) / Math.max(1, distance(p, q)));
      next.angle = l.angle + angle(a, b) - angle(p, q);
    } else if (g.mode === 'resize') next = resize(l, distance(a, center) / Math.max(1, distance(p, center)));
    else if (g.mode === 'rotate') next = { ...l, angle: l.angle + angle(a, center) - angle(p, center) };
    else next = position(next, area, layers, 6 / r.width);
    next.angle = Math.round(((next.angle + 540) % 360) - 180);
    update(next, !g.moved);
    g.moved = true;
    setDrag(true);
  }
  function up(e: PointerEvent<HTMLDivElement>) {
    points.current.delete(e.pointerId);
    if (points.current.size && gesture.current) {
      const current = layers.find(l => l.id === gesture.current?.layer?.id);
      gesture.current = { ...gesture.current, layer: current, mode: hand ? 'hand' : 'move', start: [...points.current.values()], offset };
    } else {
      gesture.current = null;
      setDrag(false);
    }
  }
  const active = layers.find(l => l.id === selected);
  const outside = active && bounds(active, area);
  const warning = outside && (outside.left < 0 || outside.right > 1 || outside.top < 0 || outside.bottom > 1);
  const render = (l: Layer, interactive: boolean) => {
    const chosen = interactive && l.id === selected;
    return <Box key={l.id} data-layer={interactive ? l.id : undefined} sx={{
      position: 'absolute', width: percent(l.width), height: percent(l.height), left: percent(l.x), top: percent(l.y),
      transform: 'translate(-50%, -50%) rotate(' + l.angle + 'deg)', cursor: l.locked ? 'default' : 'move',
      outline: chosen ? '2px solid var(--yellow-600)' : undefined, zIndex: chosen ? 1 : undefined,
    }}>
      <Box sx={{ width: '100%', height: '100%', opacity: interactive ? .25 : 1 }}>
        <Art layer={l} onMissing={chosen ? missing : undefined} />
      </Box>
      {chosen && !l.locked && ['resize', 'rotate'].map(handle => <Box key={handle} data-handle={handle}
        aria-label={t(handle)} sx={{ position: 'absolute', right: -17, [handle === 'rotate' ? 'top' : 'bottom']: -17,
          width: 34, height: 34, borderRadius: 'var(--radius-pill)', bgcolor: 'var(--paper-0)', border: '2px solid var(--yellow-600)',
          display: 'grid', placeItems: 'center', cursor: handle === 'rotate' ? 'grab' : 'nwse-resize' }}>
        {handle === 'rotate' ? '↻' : '↘'}
      </Box>)}
    </Box>;
  };
  return <Box dir="ltr" sx={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', overflow: 'hidden',
    touchAction: select ? 'none' : 'auto', position: 'relative', containerType: 'size' }}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
    <Box sx={{ width: 'min(94cqw, ' + (94 * size) + 'cqh)', aspectRatio: size,
      transform: 'translate(' + offset.x + 'px,' + offset.y + 'px) scale(' + (zoom ?? 1) + ')', position: 'relative' }}>
      {url && !frameOnly && !broken && <Box component="img" src={url} alt="" draggable={false}
        onLoad={e => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
        onError={() => setBroken(true)} sx={{ position: 'absolute', width: '100%', height: '100%', objectFit: 'contain' }} />}
      {broken && <Button onClick={() => setBroken(false)}>{t('retry')}</Button>}
      <Box ref={box} sx={{ position: 'absolute', left: frame ? percent(frame.x) : '0%', top: frame ? percent(frame.y) : '0%',
        width: frame ? percent(frame.width) : '100%', height: frame ? percent(frame.height) : '100%',
        bgcolor: frameOnly || !url ? 'var(--paper-0)' : undefined,
        outline: !small && (drag || selected || frameOnly || grid) ? '1px dashed var(--ink-700)' : undefined,
        backgroundImage: grid ? 'linear-gradient(var(--line) 1px, transparent 1px),linear-gradient(90deg,var(--line) 1px,transparent 1px)' : undefined,
        backgroundSize: '10% 10%' }}>
        {!small && <Box sx={{ position: 'absolute', inset: 0 }}>{layers.map(l => render(l, true))}</Box>}
        <Box sx={{ position: 'absolute', inset: 0, overflow: 'hidden', pointerEvents: 'none' }}>
          {layers.map(l => render(l, false))}
        </Box>
        {!layers.length && upload && <Button variant="soft" onClick={upload} sx={{
          position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', width: 'min(100%, 138px)',
          aspectRatio: 1, borderRadius: 'var(--radius-pill)', border: '1px dashed var(--ink-700)' }}>{t('drop')}</Button>}
      </Box>
    </Box>
    {warning && <Typography role="alert" sx={{ position: 'absolute', bottom: 0, bgcolor: 'var(--warning-bg)', color: 'var(--warning)', px: 1 }}>
      {outside.left >= 1 || outside.right <= 0 || outside.bottom <= 0 || outside.top >= 1 ? t('outside') : t('partial')}
    </Typography>}
  </Box>;
}
