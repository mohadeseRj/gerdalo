import { useEffect, useRef } from 'react';
import { arabic, fontFamily, type Layer } from '@/lib/editor';

export function Lettering({ layer, onMissing }: { layer: Layer; onMissing?: (missing: boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { text = '', font, weight, color, spacing, arc = 0 } = layer;
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let cancelled = false;
    void drawLettering(canvas, layer, onMissing, () => cancelled);
    return () => { cancelled = true; };
  }, [text, font, weight, color, spacing, arc, onMissing]);
  return <canvas ref={ref} aria-label={text} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'contain', fontFamily: fontFamily(font) }} />;
}

export async function drawLettering(canvas: HTMLCanvasElement, layer: Layer, onMissing?: (missing: boolean) => void,
  isCancelled = () => false, size = 180) {
    const { text = '', font, weight, color, spacing, arc = 0 } = layer;
    const source = document.createElement('canvas');
    const ink = source.getContext('2d')!;
    const family = fontFamily(font)?.replace(/var\(([^)]+)\)/, (_, key) => getComputedStyle(document.body).getPropertyValue(key)) || 'sans-serif';
    let face = (weight ?? 700) + ' ' + size + 'px ' + family;
    const draw = async () => {
      await document.fonts.load(face, text).catch(() => []);
      if (isCancelled()) return;
      if (font?.startsWith('editorFont')) {
        const check = document.createElement('canvas').getContext('2d')!;
        check.font = face + ', monospace';
        const widths = Array.from(text).map(c => check.measureText(c).width);
        check.font = face + ', serif';
        const missing = Array.from(text).some((c, i) => !/\s/.test(c) && check.measureText(c).width !== widths[i]);
        onMissing?.(missing);
        if (missing && arabic.test(text)) {
          face = (weight ?? 700) + ' ' + size + 'px ' + getComputedStyle(canvas).getPropertyValue('--font-vazirmatn');
          await document.fonts.load(face, text).catch(() => []);
          if (isCancelled()) return;
        }
      }
      const configure = () => {
        ink.font = face;
        ink.textBaseline = 'alphabetic';
        ink.direction = /^\s*\p{Script=Arabic}/u.test(text) ? 'rtl' : 'ltr';
        ink.textAlign = 'left';
        ink.letterSpacing = (arabic.test(text) ? 0 : (spacing ?? 0) * size / 180) + 'px';
        ink.fillStyle = color ?? 'currentColor';
      };
      configure();
      const bounds = ink.measureText(text);
      const ascent = Math.ceil(bounds.actualBoundingBoxAscent) + 4;
      source.width = Math.min(16384, Math.ceil(bounds.width) + 12);
      source.height = Math.max(12, ascent + Math.ceil(bounds.actualBoundingBoxDescent) + 4);
      configure();
      // Shape the entire bidi run before bending it. Rotating separate glyphs breaks Persian joining.
      ink.fillText(text, 6, ascent, source.width - 12);
      const bend = arc * Math.PI / 180;
      const radius = bend ? source.width / Math.abs(bend) : 0;
      const depth = radius * (1 - Math.cos(bend / 2));
      canvas.width = source.width + source.height;
      canvas.height = Math.ceil(source.height + depth + 4);
      const ctx = canvas.getContext('2d')!;
      if (!bend) ctx.drawImage(source, source.height / 2, 2);
      else {
        const base = source.height / 2 + 2 + (bend < 0 ? depth : 0);
        const step = Math.max(1, Math.ceil(source.width / 1800));
        for (let x = 0; x < source.width; x += step) {
          const theta = ((x + step / 2) / source.width - .5) * bend;
          ctx.setTransform(Math.cos(theta), Math.sin(theta), -Math.sin(theta), Math.cos(theta),
            canvas.width / 2 + radius * Math.sin(theta) * Math.sign(bend),
            base + radius * (1 - Math.cos(theta)) * Math.sign(bend));
          ctx.drawImage(source, x, 0, step + 1, source.height, -step / 2, -source.height / 2, step + 1, source.height);
        }
      }
    };
    await draw();
}
