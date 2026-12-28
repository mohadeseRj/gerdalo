import type { Model, Tool } from '@/lib/editor';
import { defaultStudio } from '../homepage/sections/studioImages';
import { getSiteContent, mediaUrl, type HomeContent } from '@/lib/site-content';

export const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
export const symbols: Record<string, string> = {
  heart: '♥', star: '★', flower: '✿', cat: '🐈', cake: '🎂', sun: '☀', dog: '🐕', gift: '🎁',
  bird: '🕊', tulip: '🌷', leaf: '🌿', balloon: '🎈', love: '💌', ring: '💍', fish: '🐟', rabbit: '🐇',
};

const graphics = {
  birthday: ['cake', 'gift', 'balloon', 'star'],
  love: ['heart', 'love', 'ring', 'flower'],
  animals: ['cat', 'dog', 'bird', 'rabbit'],
  nowruz: ['tulip', 'leaf', 'fish', 'sun'],
};
export const categories = Object.keys(graphics);
export const builtins: Tool[] = [
  { id: -1, kind: 'text', fa: 'زندگی زیباست', en: 'Life is beautiful', arc: 100 },
  { id: -2, kind: 'text', fa: 'همیشه بدرخش', en: 'Keep shining' },
  { id: -3, kind: 'text', fa: 'آراد ۱۰', en: 'Alex 10' },
  { id: -4, kind: 'text', fa: 'سلام دنیا', en: 'Hello world' },
  { id: -5, kind: 'template', fa: 'تولدت مبارک', en: 'Happy birthday', icon: 'cake', arc: 80 },
  { id: -6, kind: 'template', fa: 'دوستت دارم', en: 'Love you', icon: 'heart', accent: '#cf3553' },
  { id: -7, kind: 'template', fa: 'نوروز مبارک', en: 'Happy Nowruz', icon: 'flower', accent: '#097953' },
  { id: -8, kind: 'template', fa: 'بهترین دوست', en: 'Best friend', icon: 'cat' },
  { id: -9, kind: 'template', fa: 'بدرخش', en: 'Shine bright', icon: 'star', accent: '#b66b13' },
  ...Object.entries(graphics).flatMap(([category, icons], i) => icons.map((icon, j): Tool =>
    ({ id: -10 - 4 * i - j, kind: 'graphic', category, icon, fa: symbols[icon], en: symbols[icon] }))),
];

export async function studioSet(locale: string, t: (key: string) => string) {
  return (await getSiteContent<HomeContent>('home', locale))?.studio ?? defaultStudio(t);
}

// Uploaded artwork is read as bytes so saving and printing never taint the canvas.
async function local(path: string) {
  if (path.startsWith('/images/')) return path;
  const response = await fetch(mediaUrl(path), { cache: 'no-store' });
  if (!response.ok) throw new Error();
  return URL.createObjectURL(await response.blob());
}

/** The homepage studio pick; a removed artwork or product falls back to the first one. */
export async function studio(set: HomeContent['studio'], sample: string, art?: string) {
  const product = set.products.find(item => item.id === sample) ?? set.products[0];
  const design = set.designs.find(item => item.id === art) ?? set.designs[0];
  if (!product || !design) throw new Error();
  const model: Model = {
    slug: '', sample: product.id, name: product.name, description: '', seo_title: null, seo_description: null,
    photo: await local(product.image), colors: [], views: [],
    areas: [], variants: [{ id: 0, color_key: null, label: '', stock: 0, ready: false, price: 0 }],
  };
  return { model, artName: design.name, src: await local(design.image), x: product.x / 100, y: product.y / 100, size: product.size / 100 };
}
