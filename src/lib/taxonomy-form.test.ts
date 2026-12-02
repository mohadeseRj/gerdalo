import assert from 'node:assert/strict';
import { test } from 'node:test';
import { moveTaxonomyProduct, quickTagTranslation } from './taxonomy-form.ts';

test('keyboard order moves keep products unique and preserve the original list', () => {
  const initial = [7, 8, 9];
  assert.deepEqual(moveTaxonomyProduct(initial, 0, 1), [8, 7, 9]);
  assert.deepEqual(moveTaxonomyProduct(initial, 2, -1), [7, 9, 8]);
  assert.equal(moveTaxonomyProduct(initial, 0, -1), initial);
  assert.equal(moveTaxonomyProduct(initial, 2, 1), initial);
  assert.deepEqual(initial, [7, 8, 9]);
});

test('quick tag creates a Persian draft and normalizes its slug like catalog translations', () => {
  assert.deepEqual(quickTagTranslation('  طرح _ تازه! '), { name: 'طرح _ تازه!', slug: 'طرح-تازه', status: 'draft' });
  assert.deepEqual(quickTagTranslation('NEW__Tag'), { name: 'NEW__Tag', slug: 'new-tag', status: 'draft' });
  assert.equal(quickTagTranslation(' ! '), null);
});
