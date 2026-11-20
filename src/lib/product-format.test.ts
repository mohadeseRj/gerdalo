import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatProductPrice, productImageUrl } from './product-format.ts';

test('prices use thousands separators and preserve zero', () => {
  assert.equal(formatProductPrice(123456, 'en'), '123,456');
  assert.equal(formatProductPrice(0, 'en'), '0');
  assert.equal(formatProductPrice(123456, 'fa'), '۱۲۳٬۴۵۶');
});
test('public images resolve against backend and reject executable URLs', () => {
  assert.equal(productImageUrl('/images/mug.webp', 'https://api.example.test/api'), 'https://api.example.test/images/mug.webp');
  assert.equal(productImageUrl('javascript:alert(1)', 'https://api.example.test/api'), undefined);
  assert.equal(productImageUrl(null, 'https://api.example.test/api'), undefined);
});
