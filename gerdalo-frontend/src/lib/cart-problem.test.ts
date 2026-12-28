import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cartProblemKey } from './cart-problem.ts';

test('an unanswered request says so while the internet is up', () => {
  assert.equal(cartProblemKey(0, 'NETWORK_ERROR', true), 'noResponse');
});

test('the internet message is only for a browser that is really offline', () => {
  assert.equal(cartProblemKey(0, 'NETWORK_ERROR', false), 'offline');
  assert.equal(cartProblemKey(500, 'ERROR', false), 'saveError');
});

test('a refusal keeps its own message', () => {
  assert.equal(cartProblemKey(409, 'stock', true), 'stockError');
  assert.equal(cartProblemKey(409, 'price', true), 'priceError');
  assert.equal(cartProblemKey(422, 'design', true), 'unavailableError');
  assert.equal(cartProblemKey(undefined, undefined, true), 'saveError');
});
