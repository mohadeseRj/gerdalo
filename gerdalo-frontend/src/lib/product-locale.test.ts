import assert from 'node:assert/strict';
import { test } from 'node:test';
import { productApiPath, localizedProductPath } from './product-locale.ts';
test('all catalog requests carry the route locale without mutating filters', () => {
  const filters = new URLSearchParams({page:'2',q:'blue',locale:'fa'});
  assert.equal(productApiPath('products','en',filters),'/v1/products?page=2&q=blue&locale=en');
  assert.equal(filters.get('locale'),'fa');
  assert.equal(productApiPath('categories','fa'),'/v1/categories?locale=fa');
  assert.equal(productApiPath('products/english-slug','en'),'/v1/products/english-slug?locale=en');
});
test('language switch uses the destination slug or its product listing', () => {
  assert.equal(localizedProductPath('/products/english-slug/','default-slug'),'/products/default-slug');
  assert.equal(localizedProductPath('/products/','default-slug'),'/products/');
  assert.equal(localizedProductPath('/products/all/', null), '/products/all/');
  assert.equal(localizedProductPath('/blog/post','default-slug'),'/blog/post');
  assert.equal(localizedProductPath('/products/old',null),'/products/');
});
