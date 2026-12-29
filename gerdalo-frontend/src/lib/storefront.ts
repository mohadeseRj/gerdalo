export const groups = ['category', 'color', 'size', 'designer', 'style', 'topic', 'printable_on'];
export const filters = [...groups, 'min_price', 'max_price', 'in_stock', 'discount'];
export const sorts = ['newest', 'bestseller', 'price_asc', 'price_desc', 'discount', 'rating', 'relevance'];

export function digits(value: string) {
  return value.trim().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15)).replace(/[,٬،\s]/g, '');
}

export function searchTerm(value: string) {
  return Array.from(value.trim()).slice(0, 100).join('');
}

export function searchHighlight(title: string, query: string) {
  const offsets: number[] = [];
  function normalize(value: string, track = false) {
    let result = '';
    for (let i = 0; i < value.length; i++) {
      const char = value[i].replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
        .replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15))
        .replace(/[\s‌]/g, '').toLowerCase();
      if (!char) continue;
      if (track) offsets.push(i);
      result += char;
    }
    return result;
  }
  const normalized = normalize(title, true);
  const term = normalize(query).trim();
  const index = normalized.indexOf(term);
  if (!term || index < 0) return [title, '', ''];
  const start = offsets[index];
  const end = offsets[index + term.length - 1] + 1;
  return [title.slice(0, start), title.slice(start, end), title.slice(end)];
}

export function listingQuery(input: URLSearchParams) {
  const params = new URLSearchParams();
  const q = searchTerm(input.get('q') ?? '');
  if (q) params.set('q', q);
  const type = input.get('type');
  if (input.has('type')) params.set('type', !params.has('q') && (type === 'raw' || type === 'design') ? type : 'ready');
  const design = params.get('type') === 'design';
  const ready = !design && params.get('type') !== 'raw';
  for (const key of groups) {
    if (design !== ['style', 'topic', 'printable_on'].includes(key) && key !== 'designer') continue;
    if (key === 'designer' && params.get('type') === 'raw') continue;
    const values = input.get(key)?.split(',').map(value => value.trim()).filter(value => value && value.length <= 150);
    if (values?.length) params.set(key, [...new Set(values)].join(','));
  }
  for (const key of ['min_price', 'max_price', 'page']) {
    const value = digits(input.get(key) ?? '');
    if (/^\d{1,16}$/.test(value) && (key !== 'page' || +value > 0)) params.set(key, value);
  }
  if (Number(params.get('min_price')) > Number(params.get('max_price')) && params.has('max_price')) {
    params.delete('min_price');
    params.delete('max_price');
  }
  // "View all" designs of one raw product, keeping its color and size.
  const model = input.get('model');
  if (design && model && model.length <= 150) {
    params.set('model', model);
    const variant = input.get('variant') ?? '';
    if (/^\d{1,16}$/.test(variant)) params.set('variant', variant);
  }
  if (ready && input.get('discount') === '1') params.set('discount', '1');
  if (!design && input.get('in_stock') === '1') params.set('in_stock', '1');
  const sort = input.get('sort');
  if (sort && sorts.includes(sort) && (ready || !['rating', 'discount'].includes(sort)) && (sort !== 'relevance' || params.has('q'))) {
    params.set('sort', sort);
  }
  return params;
}

export function indexable(query: URLSearchParams) {
  return [...query.keys()].every(key => ['type', 'category', 'page'].includes(key)) && !query.get('category')?.includes(',');
}

export function listingPath(query: URLSearchParams) {
  return '/products?' + query.toString().replaceAll('%2C', ',');
}

export async function latestListing<T>(signal: AbortSignal, load: () => Promise<T>, apply: (data: T) => void) {
  const result = await load();
  if (!signal.aborted) apply(result);
}