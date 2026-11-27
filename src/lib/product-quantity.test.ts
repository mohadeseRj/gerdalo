import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validQuantity } from './product-quantity.ts';
test('quantity rejects invalid, fractional, negative and overstock values', () => {
  for (const value of ['', '-1', '1.5', '7', 'NaN', '1e2', '9007199254740992']) assert.equal(validQuantity(value, 6, true), false);
  for (const value of ['0','4','6']) assert.equal(validQuantity(value, 6, true), true);
});
test('unavailable combinations cannot be selected and row quantities are independent', () => {
  assert.equal(validQuantity('1', 6, false), false);
  assert.equal(validQuantity('1', 0, true), false);
  assert.equal(validQuantity('0', 0, false), true);
  assert.equal(validQuantity('4', 6, true) && validQuantity('2', 3, true), true);
});
