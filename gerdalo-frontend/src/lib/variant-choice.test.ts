import assert from 'node:assert/strict';
import test from 'node:test';
import { changeChoice, initialVariant, orderable } from './variant-choice.ts';

const v = (id: number, color: string, size: string, is_purchasable = true) => ({ id, color, size, model: null, is_purchasable });
const variants = [v(1, 'white', 'm'), v(2, 'white', 'l'), v(3, 'black', 'm'), v(4, 'black', 'l', false)];

test('a shared link opens the same combination and invalid values use the default', () => {
  assert.equal(initialVariant(variants, { color: 'black', size: 'L' }, 1)?.id, 4);
  assert.equal(initialVariant(variants, { color: 'black', size: 'l' })?.id, 4);
  assert.equal(initialVariant(variants, { color: 'pink', size: 'xxl' }, 2)?.id, 2);
  assert.equal(initialVariant(variants, {}, 3)?.id, 3);
  assert.equal(initialVariant(variants, { size: 'l' }, 3)?.id, 2);
});

test('changing color keeps the size even when it is sold out, which stays selectable and marked', () => {
  assert.equal(changeChoice(variants, variants[1], 'color', 'black').id, 4);
  assert.equal(orderable(variants, variants[1], 'color', 'black'), false);
  assert.equal(orderable(variants, variants[0], 'color', 'black'), true);
});
