import test from 'node:test';
import assert from 'node:assert/strict';
import { searchHighlight, searchTerm, latestListing, digits, indexable, listingQuery, listingPath } from './storefront.ts';

test('ad parameters leave the hub open and invalid filters do not erase valid ones', () => {
  assert.equal(listingQuery(new URLSearchParams('utm_source=home')).size, 0);
  const query = listingQuery(new URLSearchParams('type=raw&discount=1&page=-1&sort=invalid&color=black,white,black'));
  assert.equal(listingPath(query), '/products?type=raw&color=black,white');
  assert.equal(indexable(query), false);
});

test('search always restricts the result to ready products', () => {
  const query = listingQuery(new URLSearchParams('type=design&q=mug&topic=1&sort=relevance&page=2'));
  assert.equal(query.get('type'), 'ready');
  assert.equal(query.get('topic'), null);
  assert.equal(query.get('page'), '2');
  assert.equal(indexable(query), false);
});

test('single categories are indexable and price digits are normalized', () => {
  assert.equal(indexable(new URLSearchParams('type=raw&category=mug&page=2')), true);
  assert.equal(indexable(new URLSearchParams('type=raw&category=mug,shirt')), false);
  assert.equal(digits('۱۲۳٬٤٥٦'), '123456');
  assert.equal(digits('1,250'), '1250');
});

test('a late response cannot replace the last selection even if the request ignores abort', async () => {
  const first = new AbortController();
  const second = new AbortController();
  const rendered: string[] = [];
  let finish!: (value: string) => void;
  const delayed = new Promise<string>(resolve => { finish = resolve; });
  const pending = latestListing(first.signal, () => delayed, value => rendered.push(value));
  first.abort();
  await latestListing(second.signal, async () => 'black', value => rendered.push(value));
  finish('red');
  await pending;
  assert.deepEqual(rendered, ['black']);
});
test('search limits characters and highlights matching plain text without rewriting its spelling', () => {
  assert.equal(searchTerm('  ' + '🔎'.repeat(101)), '🔎'.repeat(100));
  assert.deepEqual(searchHighlight('<b>کیف‌  ۱۲</b>', 'كيف ١2'), ['<b>', 'کیف‌  ۱۲', '</b>']);
  assert.deepEqual(searchHighlight('تی‌شرت', 'تیشرت'), ['', 'تی‌شرت', '']);
  assert.deepEqual(searchHighlight('Red BAG', 'bag'), ['Red ', 'BAG', '']);
  assert.deepEqual(searchHighlight('Bag', 'designer'), ['Bag', '', '']);
});
