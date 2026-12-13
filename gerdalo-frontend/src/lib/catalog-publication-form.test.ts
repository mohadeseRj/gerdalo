import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminName, copyPersian, editableTranslations, firstErrorLocale, isPublishedAt, publicationErrors, setPublication, translationEdits } from './catalog-publication-form.ts';

test('active languages keep independent values and slug suggestions preserve a manual edit', () => {
  const form = editableTranslations('product', ['fa', 'en', 'de'], { fa: { name: 'لباس', slug: 'لباس' } });
  form.en = translationEdits(form.en, { name: 'Blue Shirt' });
  assert.equal(form.en.slug, 'blue-shirt');
  form.en = translationEdits(form.en, { slug: 'manual' });
  form.en = translationEdits(form.en, { name: 'Another Shirt' });
  assert.equal(form.en.slug, 'manual');
  form.en = copyPersian(form.fa, form.en);
  assert.equal(form.en.name, 'لباس');
  assert.equal(form.en.slug, 'manual');
  assert.equal(form.de.status, 'draft');
});

test('one-language publication preserves text and reports only that language’s required fields', () => {
  const languages = ['fa', 'en', 'de'];
  const form = setPublication({ fa: { name: 'لباس', status: 'published' }, en: { name: 'Dress' } }, languages, 'only', 'en');
  assert.equal(form.fa.name, 'لباس');
  assert.deepEqual(languages.map(code => form[code].status), ['draft', 'published', 'draft']);
  const errors = publicationErrors(form, { en: ['variants.42.color'] });
  assert.deepEqual(Object.keys(errors), ['translations.en.slug', 'translations.en.variants.42.color']);
  assert.equal(firstErrorLocale(errors, languages), 'en');
  assert.equal(setPublication(form, languages, 'unpublish', 'en').en.status, 'draft');
  assert.equal(adminName({ fa: {}, en: form.en }), 'Dress');
  assert.equal(adminName({ de: { name: 'Kleid' }, en: form.en }), 'Dress');
});

test('category warning uses the expected product publication date', () => {
  const category = { status: 'published', published_at: '2026-12-03 10:00:00' } as const;
  assert.equal(isPublishedAt(category, Date.parse('2026-12-03T09:00:00Z')), false);
  assert.equal(isPublishedAt(category, Date.parse('2026-12-03T11:00:00Z')), true);
  assert.equal(isPublishedAt({ status: 'draft' }, Date.now()), false);
});
