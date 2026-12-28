import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiSlug } from './slug.ts';

const persian = 'تیشرت-نام';
const once = encodeURIComponent(persian);

test('a Persian route parameter is not encoded twice', () => {
  assert.equal(apiSlug(once), once);
  assert.equal(apiSlug(persian), once);
});

test('latin slugs stay as they are and a broken parameter is no page', () => {
  assert.equal(apiSlug('mag-seramiki-gol'), 'mag-seramiki-gol');
  assert.equal(apiSlug('%E0%A4%A'), null);
});
