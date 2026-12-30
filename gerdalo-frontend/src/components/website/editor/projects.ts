import { designIds, type Design, type Layer, type Model } from '@/lib/editor';
import apiClient, { ApiError } from '@/lib/api-client';
import { authService } from '@/services/auth.service';
import { api } from './library';
import { drawLettering } from './Lettering';

export type SavedLayer = Omit<Layer, 'src'> & { asset: string };
export type Snapshot = {
  current: number; area: number;
  items: { slug?: string; sample?: string; variant: number; name?: string; pages: SavedLayer[][]; approved?: boolean; source?: number }[];
  files: { asset: string; name: string }[];
};
export type Project = {
  id: string; name: string; revision: number; guest: boolean; updated: string; expires: string; kept: boolean; snapshot?: Snapshot; printed: boolean;
};
export type Draft = { designs: Design[]; current: number; area: number; files: Layer[] };
export type Brief = { item: number; page: number; name: string; width_cm: number; height_cm: number }[];
export const endpoint = '/v1/editor-projects';
const keyName = 'editor-key';
const cache = new Map<string, Blob>();
const assetKeys = new WeakMap<Blob, string>();
const prepared = new Map<string, Promise<string>>();
const uploaded = new Set<string>();

function key() {
  let key = sessionStorage.getItem(keyName);
  if (!key) {
    key = Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2, '0')).join('');
    sessionStorage.setItem(keyName, key);
  }
  return key;
}

export function request<T>(path = '', method = 'GET', body?: object) {
  return apiClient<T>(endpoint + path, { method, body: body && JSON.stringify(body), cache: 'no-store',
    disable401Redirect: true, headers: { 'X-Editor-Key': key() } });
}

async function binary(path: string, blob?: Blob) {
  const token = authService.getToken();
  const response = await fetch(api + endpoint + path, {
    method: blob ? 'PUT' : 'GET', body: blob, cache: 'no-store',
    headers: { 'X-Editor-Key': key(), ...(token && { Authorization: 'Bearer ' + token }),
      ...(blob && { 'Content-Type': 'application/octet-stream' }) },
  });
  if (!response.ok) throw new ApiError(response.status, 'asset');
  return response;
}

export async function fileUrl(id: string, hash: string) {
  if (!cache.has(hash)) cache.set(hash, await (await binary('/' + id + '/assets/' + hash)).blob());
  uploaded.add(id + '/' + hash);
  return URL.createObjectURL(cache.get(hash)!);
}

function asBlob(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error())));
}

async function raster(l: Layer, width: number) {
  if (l.kind === 'text') {
    const canvas = document.createElement('canvas');
    const size = Math.max(180, Math.min(1200, Math.ceil(width / Math.max(1, (l.text?.length ?? 1) * .5))));
    await drawLettering(canvas, l, undefined, undefined, size);
    return asBlob(canvas);
  }
  const bytes = await (await fetch(l.src!)).blob();
  if (!l.color && ['image/jpeg', 'image/png', 'image/webp'].includes(bytes.type)) return bytes;
  const image = new Image();
  image.src = l.src!;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(image, 0, 0);
  if (l.color) {
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = l.color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return asBlob(canvas);
}

function identify(l: Layer, width: number) {
  return l.kind === 'text' ? JSON.stringify([l.text, l.font, l.weight, l.color, l.arc, l.spacing, width]) : l.src + ':' + l.color;
}

const rasterWidth = (model: Model, page: number, l: Layer) => Math.round((model.areas[page].pixel_width || 1800) * l.width);

async function asset(l: Layer, width: number) {
  if (l.asset && l.kind === 'image' && cache.has(l.asset)) return l.asset;
  const identity = identify(l, width);
  if (!prepared.has(identity)) prepared.set(identity, (async () => {
    const blob = await raster(l, width);
    if (assetKeys.has(blob)) return assetKeys.get(blob)!;
    const bytes = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
    const hash = Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, '0')).join('');
    cache.set(hash, blob);
    assetKeys.set(blob, hash);
    return hash;
  })().catch(error => { prepared.delete(identity); throw error; }));
  return prepared.get(identity)!;
}

export async function serialize(draft: Draft): Promise<Snapshot> {
  const items = [];
  for (const design of draft.designs) {
    const pages = [];
    for (const [index, layers] of design.pages.entries()) {
      const page = [];
      for (const l of layers) {
        // Older pending uploads can still carry the library's aspect ratio on the layer.
        const { src, pixelWidth, pixelHeight, aspect, ...rest } = l as Layer & { aspect?: number };
        const hash = await asset(l, rasterWidth(design.model, index, l));
        page.push({ ...rest, asset: hash });
      }
      pages.push(page);
    }
    items.push({ slug: design.model.slug || undefined, sample: design.model.sample, variant: design.variant.id,
      pages, approved: !!design.approved, source: designIds(design)[0] });
  }
  const files = [];
  for (const file of draft.files) files.push({ name: file.name, asset: await asset(file, 0) });
  return { items, files, area: draft.area, current: draft.current };
}

export async function persist(project: Project, snapshot: Snapshot) {
  const hashes = new Set([...snapshot.files, ...snapshot.items.flatMap(item => item.pages.flat())].map(l => l.asset));
  for (const hash of hashes) {
    if (uploaded.has(project.id + '/' + hash)) continue;
    const blob = cache.get(hash);
    if (!blob) throw new Error('asset');
    await binary('/' + project.id + '/assets/' + hash, blob);
    uploaded.add(project.id + '/' + hash);
  }
  return request<Project>('/' + project.id, 'PUT', { revision: project.revision, snapshot });
}

/** `stored` reads a product, colour or size that stopped selling, so the design on it still opens. */
export async function restore(project: Project, load: (slug: string, sample?: string) => Promise<Model>,
  stored: (slug: string) => Promise<Model>): Promise<Draft> {
  const snapshot = project.snapshot!;
  const designs = await Promise.all(snapshot.items.map(async item => {
    const saved = !!project.id && !!item.slug;
    let model = await load(item.slug ?? '', item.sample).catch(reason => {
      if (!saved || (reason instanceof ApiError && reason.status !== 404)) throw reason;
      return stored(item.slug!);
    });
    if (saved && !model.variants.some(v => v.id === item.variant)) model = await stored(item.slug!);
    const variant = model.variants.find(v => v.id === item.variant);
    if (!variant) throw new Error('variant');
    const pages = await Promise.all(item.pages.map((page, index) => Promise.all(page.map(async l => {
      if (l.kind !== 'text') return { ...l, src: await fileUrl(project.id, l.asset) };
      // Drawing the same text again can give other bytes, which the server reads as a changed design and
      // drops its confirmation. Unchanged text keeps the picture that was saved.
      if (l.asset) {
        if (!cache.has(l.asset)) await fileUrl(project.id, l.asset);
        prepared.set(identify(l, rasterWidth(model, index, l)), Promise.resolve(l.asset));
      }
      return { ...l, src: undefined };
    }))));
    // Drafts made before layers carried their design name it only on the item.
    if (item.source && !pages.some(page => page.some(l => l.design))) {
      const art = pages.flat().find(l => l.kind === 'image');
      if (art) art.design = item.source;
    }
    return { model, variant, pages: pages as Layer[][], approved: item.approved };
  }));
  const files = await Promise.all(snapshot.files.map(async f => {
    const src = await fileUrl(project.id, f.asset);
    const image = new Image();
    image.src = src;
    await image.decode();
    return { ...f, src, id: crypto.randomUUID(), kind: 'image' as const, width: 1, height: 1, angle: 0, x: .5, y: .5,
      pixelWidth: image.naturalWidth, pixelHeight: image.naturalHeight };
  }));
  return { designs, files, area: snapshot.area, current: snapshot.current };
}
export type Pending = { project?: Project; snapshot: Snapshot; blobs: [string, Blob][] };
async function local(method: 'put' | 'get' | 'delete', pending?: Pending): Promise<Pending | undefined> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('gerdalo-editor', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('projects');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const session = key();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('projects', method === 'get' ? 'readonly' : 'readwrite');
    const store = tx.objectStore('projects');
    const req = method === 'put' ? store.put(pending, session) : method === 'get' ? store.get(session) : store.delete(session);
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onabort = () => { db.close(); reject(tx.error); };
  });
}
export async function keep(project: Project | undefined, snapshot: Snapshot) {
  const hashes = [...snapshot.files, ...snapshot.items.flatMap(item => item.pages.flat())].map(l => l.asset);
  const blobs = Array.from(new Set(hashes)).map(hash => [hash, cache.get(hash)!] as [string, Blob]);
  await local('put', { project, snapshot, blobs });
}
export async function pending() {
  const record = await local('get');
  if (record) record.blobs.forEach(([hash, blob]) => cache.set(hash, blob));
  return record;
}
export async function clearPending() { await local('delete'); }

export async function makePrint(project: Project, index: number) {
  const brief = await request<Brief>('/' + project.id + '/print', 'POST', { revision: project.revision, item: index });
  return Promise.all(brief.map(async p => ({
    ...p, src: URL.createObjectURL(await (await binary('/' + project.id + '/print/' + p.item + '/' + p.page)).blob()),
  })));
}
