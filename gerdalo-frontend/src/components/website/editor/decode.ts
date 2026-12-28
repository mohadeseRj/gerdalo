import type { Area } from '@/lib/editor';

async function pdf(file: File, area: Area) {
  const { getDocument, GlobalWorkerOptions } = await import('pdfjs-dist');
  GlobalWorkerOptions.workerSrc = new URL('pdfjs-dist/build/pdf.worker.min.mjs', import.meta.url).toString();
  const task = getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, useWorkerFetch: false, disableFontFace: true });
  try {
    const doc = await task.promise;
    if (doc.numPages !== 1) throw new Error('singlePage');
    const page = await doc.getPage(1);
    const original = page.getViewport({ scale: 1 });
    const target = Math.min(4096, Math.max(1600, area.pixel_width, area.pixel_height));
    const viewport = page.getViewport({ scale: target / Math.max(original.width, original.height) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(viewport.width);
    canvas.height = Math.ceil(viewport.height);
    const canvasContext = canvas.getContext('2d')!;
    await page.render({ canvas, canvasContext, viewport, background: 'rgba(0,0,0,0)' }).promise;
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error())));
  } finally { await task.destroy(); }
}

async function vector(file: File) {
  const text = await file.text();
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet|<script|<foreignObject|<iframe|<style|\son\w+\s*=|@import/i.test(text)) throw new Error();
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
  const svg = doc.documentElement;
  if (svg.localName !== 'svg' || svg.namespaceURI !== 'http://www.w3.org/2000/svg' || doc.querySelector('parsererror')) throw new Error();
  for (const element of [svg, ...doc.querySelectorAll('*')]) {
    for (const attribute of Array.from(element.attributes)) {
      if (attribute.localName === 'href' && !attribute.value.startsWith('#')) throw new Error();
      if (/url\s*\(\s*['"]?(?!#)/i.test(attribute.value)) throw new Error();
    }
  }
  const view = svg.getAttribute('viewBox')?.trim().split(/[ ,]+/).map(Number);
  const width = view?.[2] || parseFloat(svg.getAttribute('width') ?? '');
  const height = view?.[3] || parseFloat(svg.getAttribute('height') ?? '');
  if (!(width > 0 && height > 0 && Number.isFinite(width + height))) throw new Error();
  const scale = 2048 / Math.max(width, height);
  if (!view) svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.setAttribute('width', String(width * scale));
  svg.setAttribute('height', String(height * scale));
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
}

export async function decode(file: File, formats: string[], area: Area) {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...header);
  const kind = signature.startsWith('\x89PNG') ? 'png' : signature.startsWith('\xff\xd8\xff') ? 'jpeg'
    : signature.startsWith('RIFF') && signature.endsWith('WEBP') ? 'webp'
    : signature.startsWith('%PDF-') ? 'pdf' : /\.svg$/i.test(file.name) ? 'svg'
    : /\.hei[cf]$/i.test(file.name) || /image\/hei[cf]/.test(file.type) ? 'heic' : '';
  if (!formats.includes(kind)) throw new Error();
  let blob: Blob = file;
  if (kind === 'heic') {
    if (signature.slice(4) === 'ftypavif') {
      // Some HEIF containers use AV1. The browser decodes these directly.
      blob = new Blob([file], { type: 'image/avif' });
    } else {
      const { heicTo } = await import('heic-to/next');
      blob = await heicTo({ blob: file, type: 'image/png' });
    }
  } else if (kind === 'pdf') blob = await pdf(file, area);
  else if (kind === 'svg') {
    blob = await vector(file);
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return { blob, width: image.naturalWidth, height: image.naturalHeight, vector: true };
    } finally { URL.revokeObjectURL(url); }
  }
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  bitmap.close();
  return { blob, width, height, vector: kind === 'pdf' };
}
