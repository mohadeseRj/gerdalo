import assert from 'node:assert/strict';
import { test } from 'node:test';
import { rawCombinations } from './raw-catalog-form.ts';

test('raw combinations preserve edited stock and use an optional color and size', () => {
  const edited = { color_key: 'red', size_key: null, values: ['۳۰۰ میلی‌لیتر'], price_toman: 125000, stock: 7, is_active: true };
  const { rows, total } = rawCombinations({
    color_keys: ['red', 'blue'], size_keys: [], options: [{ name: 'ظرفیت', values: ['۳۰۰ میلی‌لیتر', '۵۰۰ میلی‌لیتر', ''] }],
    combinations: [edited],
  });
  assert.equal(total, 4);
  assert.deepEqual(rows[0], edited);
  assert.deepEqual(rows[3], { color_key: 'blue', size_key: null, values: ['۵۰۰ میلی‌لیتر'], price_toman: 0, stock: 0, is_active: true });
  assert.equal(rawCombinations({ color_keys: [], size_keys: [], options: [], combinations: [] }).rows.length, 1);
});

test('raw combination expansion stops at the supported row limit', () => {
  const result = rawCombinations({
    color_keys: ['red', 'blue'], size_keys: ['s', 'm', 'l'],
    options: ['ظرفیت', 'اندازه'].map(name => ({ name, values: Array.from({ length: 10 }, (_, index) => String(index)) })),
    combinations: [],
  });
  assert.deepEqual(result, { rows: [], total: 600 });
});
