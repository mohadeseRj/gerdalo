/** Models chosen on a design page, kept in the address as "classic-mug:12,tshirt". */
export type Choice = { slug: string; variant?: number };
export const modelLimit = 5;

export function parseChoices(value: string | null | undefined): Choice[] {
  const choices: Choice[] = [];
  for (const part of (value ?? '').split(',')) {
    const [slug, variant] = part.split(':');
    if (!slug || choices.some(item => item.slug === slug)) continue;
    choices.push(Number(variant) > 0 ? { slug, variant: Number(variant) } : { slug });
  }
  return choices.slice(0, modelLimit);
}

export const formatChoices = (choices: Choice[]) =>
  choices.map(item => item.variant ? `${item.slug}:${item.variant}` : item.slug).join(',');

/** Adds or removes a model; returns null when a sixth one is asked for. */
export function toggleChoice(choices: Choice[], next: Choice): Choice[] | null {
  if (choices.some(item => item.slug === next.slug)) return choices.filter(item => item.slug !== next.slug);
  return choices.length >= modelLimit ? null : [...choices, next];
}

export const editorPath = (design: string, choices: Choice[]) =>
  `/editor/?design=${encodeURIComponent(design)}&products=${encodeURIComponent(formatChoices(choices))}`;
