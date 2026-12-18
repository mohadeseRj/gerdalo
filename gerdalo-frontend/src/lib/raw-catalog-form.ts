import type { RawCombination, RawDraft } from '@/services/rawCatalogService';

export function combinationKey(row: Pick<RawCombination, 'color_key' | 'size_key' | 'values'>) {
  return JSON.stringify([row.color_key, row.size_key, row.values]);
}

export function cleanRawOptions(options: RawDraft['options']) {
  return options.map(option => ({ name: option.name.trim(), values: option.values.map(value => value.trim()).filter(Boolean) }));
}

export function rawCombinations(draft: Pick<RawDraft, 'color_keys' | 'size_keys' | 'options' | 'combinations'>) {
  const colors = draft.color_keys.length ? draft.color_keys : [null];
  const sizes = draft.size_keys.length ? draft.size_keys : [null];
  const groups = cleanRawOptions(draft.options).map(option => [...new Set(option.values)]).filter(values => values.length);
  const total = colors.length * sizes.length * groups.reduce((count, values) => count * values.length, 1);
  if (total > 300) return { rows: [], total };
  const values = groups.reduce<string[][]>((items, group) => items.flatMap(item => group.map(value => [...item, value])), [[]]);
  const edited = new Map(draft.combinations.map(row => [combinationKey(row), row]));
  const rows = colors.flatMap(color_key => sizes.flatMap(size_key => values.map(selected => {
    const key = { color_key, size_key, values: selected };
    return edited.get(combinationKey(key)) ?? { ...key, price_toman: 0, stock: 0, is_active: true };
  })));
  return { rows, total };
}
