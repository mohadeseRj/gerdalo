import type { Model, Tool } from '@/lib/editor';
import { DESIGN_IMAGES, PRODUCT_IMAGES } from '../homepage/sections/studioImages';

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

export function studio(sample?: string, art?: string, name = '') {
  if (!sample || !art || !Object.hasOwn(PRODUCT_IMAGES, sample) || !Object.hasOwn(DESIGN_IMAGES, art)) return;
  const photo = PRODUCT_IMAGES[sample as keyof typeof PRODUCT_IMAGES];
  const src = DESIGN_IMAGES[art as keyof typeof DESIGN_IMAGES];
  const placement: Record<string, [number, number, number]> = {
    tshirt: [.5, .5, .42], mug: [.37, .48, .38], phone: [.5, .52, .36], tote: [.5, .68, .4], sweatshirt: [.5, .44, .4],
  };
  const [x, y, size] = placement[sample];
  const model: Model = {
    slug: '', sample, name, description: '', seo_title: null, seo_description: null, photo, colors: [], views: [],
    areas: [], variants: [{ id: 0, color_key: null, label: '', stock: 0, ready: false, price: 0 }],
  };
  return { model, src, x, y, size };
}
