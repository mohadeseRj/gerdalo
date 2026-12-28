import type { Layer } from '@/lib/editor';

/** What passes between the product page and the editor without going through the address. */
let file: { model: string; layer: Layer } | undefined;

export const giveFile = (model: string, layer: Layer) => { file = { model, layer }; };

/** Kept until another file replaces it, so a retry after a failed load still has it. */
export const takeFile = (model: string) => file?.model === model ? file : undefined;

const choice = (model: string) => 'editor-choice:' + model;
export const rememberChoice = (model: string, variant: number) => window.sessionStorage.setItem(choice(model), String(variant));
export function lastChoice(model: string) {
  const value = Number(window.sessionStorage.getItem(choice(model))) || undefined;
  window.sessionStorage.removeItem(choice(model));
  return value;
}
