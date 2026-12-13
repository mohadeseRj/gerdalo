import assert from 'node:assert/strict';
import { test } from 'node:test';
import { localizedTaxonomyPath, taxonomyPageNumber } from './taxonomy-locale.ts';

test('locale switching uses the correct path and falls back when a translation is unpublished', () => {
  const paths = JSON.stringify({ fa: '/collections/featured-fa', en: '/collections/featured-en' });
  assert.equal(localizedTaxonomyPath(paths, 'en'), '/collections/featured-en');
  assert.equal(localizedTaxonomyPath('{"fa":"/designers/studio-fa/collections/main-fa"}', 'en'), '/products');
  assert.equal(localizedTaxonomyPath('{"en":"/designers/studio-en/tags/favorites"}', 'en'), '/designers/studio-en/tags/favorites');
  assert.equal(localizedTaxonomyPath('{"en":"//unexpected.invalid/"}', 'en'), '/products');
  assert.equal(localizedTaxonomyPath('malformed', 'en'), '/products');
});

test('page accepts only one bounded positive integer', () => {
  assert.equal(taxonomyPageNumber('2'), 2);
  assert.equal(taxonomyPageNumber('1000000'), 1000000);
  for (const invalid of ['-2', '1e2', '0', '1000001', ['2', '3'], undefined]) {
    assert.equal(taxonomyPageNumber(invalid), 1);
  }
});
