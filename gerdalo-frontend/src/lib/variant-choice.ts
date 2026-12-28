/** Choosing the combination of a ready product from color, size and model. */
export type Choosable = {
  id: number; color: string | null; size: string | null; model: string | null; is_purchasable: boolean;
};

export type Selection = { color: string | null; size: string | null; model: string | null };

export function selectionOf(variant: Choosable): Selection {
  return { color: variant.color, size: variant.size, model: variant.model };
}

const matches = (variant: Choosable, selection: Partial<Selection>) =>
  Object.entries(selection).every(([field, value]) => variant[field as keyof Selection] === value);

/**
 * The combination a link or card asks for. Valid URL choices win, then the variant named by the
 * card, then the server's default; anything invalid falls back to the next one.
 */
export function initialVariant<T extends Choosable>(
  variants: T[], url: { color?: string | null; size?: string | null; model?: string | null }, preferred?: number | null,
): T | undefined {
  const fallback = variants.find(variant => variant.id === preferred) ?? variants.find(v => v.is_purchasable) ?? variants[0];
  const wanted: Partial<Selection> = {};
  for (const field of ['color', 'size', 'model'] as const) {
    const value = url[field]?.toLowerCase();
    const found = value ? variants.find(variant => variant[field]?.toLowerCase() === value) : undefined;
    if (found) wanted[field] = found[field];
  }
  if (!Object.keys(wanted).length || !fallback) return fallback;
  if (matches(fallback, wanted)) return fallback;
  return variants.find(variant => matches(variant, wanted) && variant.is_purchasable)
    ?? variants.find(variant => matches(variant, wanted)) ?? fallback;
}

/** Changing one choice keeps the others whenever that combination exists, even if it is sold out. */
export function changeChoice<T extends Choosable>(variants: T[], current: T, field: keyof Selection, value: string): T {
  const candidates = variants.filter(variant => variant[field] === value);
  const score = (variant: T) => (['color', 'size', 'model'] as const)
    .filter(other => other !== field && variant[other] === current[other]).length * 2 + (variant.is_purchasable ? 1 : 0);
  return candidates.reduce((best, variant) => (score(variant) > score(best) ? variant : best), candidates[0] ?? current);
}

/** Whether picking this value, with the other current choices, can be ordered. */
export function orderable<T extends Choosable>(variants: T[], current: T, field: keyof Selection, value: string): boolean {
  const next = changeChoice(variants, current, field, value);
  return next.is_purchasable && (['color', 'size', 'model'] as const)
    .every(other => other === field || next[other] === current[other]);
}
