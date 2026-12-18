import type { ReadyVariant } from '@/services/readyCatalogService';

export function toggleReadyColor(current: number[], variants: ReadyVariant[], color: string | null, checked: boolean) {
  const group = new Set(variants.filter(variant => variant.color_key === color).map(variant => variant.id));
  return checked ? [...new Set([...current, ...group])] : current.filter(id => !group.has(id));
}

export function readyPrice(base: number, share: number, discount: number) {
  const original = base + share;
  if (!Number.isSafeInteger(original) || original < 0 || !Number.isInteger(share) || share < 0
    || !Number.isInteger(discount) || discount < 0 || discount > 100) return null;
  return { original, final: original - Number((BigInt(original) * BigInt(discount) + BigInt(50)) / BigInt(100)) };
}
