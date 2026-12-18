import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readyPrice, toggleReadyColor } from './ready-catalog-form.ts';

test('selecting a color adds every size and removing it keeps other colors', () => {
  const variants = [
    { id: 1, color_key: 'red', size_key: 's', values: [], price_toman: 1200, stock: 3 },
    { id: 2, color_key: 'red', size_key: 'm', values: [], price_toman: 1300, stock: 3 },
    { id: 3, color_key: 'blue', size_key: 'm', values: [], price_toman: 1400, stock: 3 },
  ];
  assert.deepEqual(toggleReadyColor([2, 3], variants, 'red', true), [2, 3, 1]);
  assert.deepEqual(toggleReadyColor([1, 2, 3], variants, 'red', false), [3]);
});

test('ready totals use whole toman and round the discount amount half up', () => {
  assert.deepEqual(readyPrice(1000, 5, 10), { original: 1005, final: 904 });
  assert.deepEqual(readyPrice(Number.MAX_SAFE_INTEGER - 1, 1, 100), { original: Number.MAX_SAFE_INTEGER, final: 0 });
  assert.equal(readyPrice(Number.MAX_SAFE_INTEGER, 1, 0), null);
});
