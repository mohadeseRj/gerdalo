import type { PublicRawItem, RawArea } from '../services/rawCatalogService';

export type Variant = NonNullable<PublicRawItem['variants']>[number];
export type Area = Pick<RawArea, 'name' | 'width_mm' | 'height_mm' | 'frame' | 'pixel_width' | 'pixel_height' | 'side'>;
export type Model = PublicRawItem & {
  model3d?: string;
  sample?: string;
  areas: Area[]; variants: Variant[]; guide?: string;
  views: { color: string; side: string; url: string }[];
};
export type Tool = {
  id: number; kind: 'text' | 'graphic' | 'template' | 'font'; fa: string; en?: string;
  asset?: string; icon?: string; category?: string; keywords?: string; accent?: string; arc?: number;
  popular?: boolean; published?: boolean; license?: string;
};
export type Catalog = {
  models: { slug: string; name: string; photo: string; type: string | null }[];
  tools: Tool[]; maxKb: number; formats: string[]; minimum: number; warning: number;
};
export type Layer = {
  asset?: string;
  /** Set on gallery art: the approved design version it shows. */
  design?: number;
  id: string; kind: 'text' | 'image' | 'graphic'; name: string; src?: string;
  x: number; y: number; width: number; height: number; angle: number; locked?: boolean;
  text?: string; font?: string; color?: string; arc?: number; spacing?: number; weight?: number;
  pixelWidth?: number; pixelHeight?: number; flipX?: boolean; flipY?: boolean;
  crop?: { left: number; right: number; top: number; bottom: number };
};
export type Design = { model: Model; variant: Variant; pages: Layer[][]; approved?: boolean };
/** The gallery designs on a product; each is charged once however often it appears. */
export const designIds = (design: Pick<Design, 'pages'>) =>
  [...new Set(design.pages.flatMap(page => page.flatMap(item => item.design ? [item.design] : [])))];
export const limit = 20;
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const ratio = (a: Area) => a.width_mm && a.height_mm ? a.width_mm / a.height_mm : 1;
export const arabic = /\p{Script=Arabic}/u;
export const defaultFont = (text: string, locale: string) => arabic.test(text) || locale === 'fa' ? 'vazir' : 'quick';
export const fontFamily = (font?: string) => ({ vazir: 'var(--font-vazirmatn)', quick: 'var(--font-quicksand)', lora: 'var(--font-lora)' }[font ?? ''] ?? font);
export const fontFor = (text: string, font?: string) => arabic.test(text) && ['quick', 'lora'].includes(font ?? '') ? 'vazir' : font;
export const id = () => crypto.randomUUID();

export function layer(kind: Layer['kind'], name: string, area: Area, aspect = 1): Layer {
  const scale = ratio(area) / aspect;
  return { id: id(), name, kind, x: .5, y: .5, angle: 0, width: Math.min(1, 1 / scale), height: Math.min(1, scale) };
}

export function textLayer(text: string, locale: string, area: Area, arc = 0): Layer {
  const aspect = Math.max(1.3, Math.min(10, text.length * .55)) / (1 + Math.abs(arc) / 100);
  const base = layer('text', text, area, aspect);
  return { ...base, width: base.width * .78, height: base.height * .78, text, font: defaultFont(text, locale), arc, weight: 700, color: '#202127' };
}

export function quality(l: Layer, area: Area) {
  if (!l.pixelWidth || !l.pixelHeight || !area.width_mm || !area.height_mm) return null;
  const crop = l.crop;
  const x = crop ? 1 - crop.left - crop.right : 1;
  const y = crop ? 1 - crop.top - crop.bottom : 1;
  return Math.min(l.pixelWidth * x * 25.4 / (area.width_mm * l.width), l.pixelHeight * y * 25.4 / (area.height_mm * l.height));
}

/** An uploaded picture centred on a print area; `scale` is its share of the largest size that fits. */
export function placed(name: string, area: Area, width: number, height: number, vector: boolean, scale = 1): Layer {
  const fit = layer('image', name, area, width / height);
  return { ...fit, width: fit.width * scale, height: fit.height * scale,
    pixelWidth: vector ? undefined : width, pixelHeight: vector ? undefined : height };
}

export type Verdict = 'good' | 'low' | 'blocked';
export const verdict = (ppi: number | null, minimum: number, warning: number): Verdict =>
  ppi === null || ppi >= warning ? 'good' : ppi >= minimum ? 'low' : 'blocked';

/** The largest scale at which a picture still reaches the lowest printable resolution. */
export function printableScale(l: Layer, area: Area, minimum: number) {
  const full = quality(l, area);
  return full === null ? 1 : Math.min(1, full / minimum);
}

export function bounds(l: Layer, area: Area) {
  const rad = l.angle * Math.PI / 180;
  const cos = Math.abs(Math.cos(rad)), sin = Math.abs(Math.sin(rad));
  const w = l.width * cos + l.height * sin / ratio(area);
  const h = l.height * cos + l.width * sin * ratio(area);
  return { w, h, left: l.x - w / 2, right: l.x + w / 2, top: l.y - h / 2, bottom: l.y + h / 2 };
}

export function position(l: Layer, area: Area, others: Layer[], tolerance: number): Layer {
  const b = bounds(l, area);
  const snap = (n: number, targets: number[]) => {
    const best = targets.reduce((a, v) => Math.abs(v - n) < Math.abs(a - n) ? v : a, .5);
    return Math.abs(n - best) <= tolerance ? best : n;
  };
  const rest = others.filter(o => o.id !== l.id);
  return { ...l, x: snap(l.x, rest.flatMap(o => {
    const ob = bounds(o, area);
    return [o.x, ob.left + b.w / 2, ob.right - b.w / 2];
  })), y: snap(l.y, rest.flatMap(o => {
    const ob = bounds(o, area);
    return [o.y, ob.top + b.h / 2, ob.bottom - b.h / 2];
  })) };
}

export function transfer(l: Layer, from: Area, to: Area): Layer {
  const scale = ratio(to) / ratio(from);
  return { ...l, id: id(), width: l.width * Math.min(1, 1 / scale), height: l.height * Math.min(1, scale) };
}

export function resize(l: Layer, scale: number) {
  const factor = clamp(scale, .02 / Math.max(l.width, l.height), 3 / Math.max(l.width, l.height));
  return { ...l, width: l.width * factor, height: l.height * factor };
}

export function moveOrder<T>(items: T[], from: number, to: number) {
  const next = [...items];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function photo(model: Model, variant: Variant, area: Area) {
  if (area.side && area.side !== 'front') return model.views.find(v => v.color === variant.color_key && v.side === area.side)?.url;
  return model.colors.find(c => c.key === variant.color_key)?.photo || model.photo;
}

type ArtRef = { id: number; slug: string };
/**
 * The number gallery art takes on another product, or undefined when that product does not allow it.
 * The same file has the same number on every product; a product that stopped selling lists no designs in `from`.
 */
export function movedDesign(design: number, from: ArtRef[], to: ArtRef[]): number | undefined {
  if (to.some(item => item.id === design)) return design;
  const slug = from.find(item => item.id === design)?.slug;
  return to.find(item => item.slug === slug)?.id;
}
