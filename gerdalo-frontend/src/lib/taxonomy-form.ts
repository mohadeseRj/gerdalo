export function moveTaxonomyProduct<T>(products: T[], index: number, direction: -1 | 1): T[] {
  const destination = index + direction;
  if (index < 0 || index >= products.length || destination < 0 || destination >= products.length) return products;
  const next = [...products];
  [next[index], next[destination]] = [next[destination], next[index]];
  return next;
}

export function quickTagTranslation(raw: string) {
  const name = raw.trim();
  const slug = name.toLowerCase().replace(/[\s_]+/gu, '-').replace(/[^\p{L}\p{N}-]+/gu, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
  if (!name || !slug) return null;
  return { name, slug, status: 'draft' as const };
}
