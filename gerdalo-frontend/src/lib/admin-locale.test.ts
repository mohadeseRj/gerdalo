import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalAdminPath } from './admin-locale.ts';

test('English admin URLs canonicalize to Persian, including nested pages', () => {
  assert.equal(canonicalAdminPath('/grdl-pnl', '/grdl-pnl/', 'en'), '/grdl-pnl/');
  assert.equal(canonicalAdminPath('/grdl-pnl/catalog/products/', '/grdl-pnl/', 'en'), '/grdl-pnl/catalog/products/');
  assert.equal(canonicalAdminPath('/grdl-pnl/', '/grdl-pnl/', 'fa'), null);
  assert.equal(canonicalAdminPath('/grdl-pnl/', '/grdl-pnl/'), null);
});

test('shared sign-in, customer and designer paths retain their locale', () => {
  for (const path of ['/authentication/sign-in/', '/studio/', '/account/', '/products/', '/grdl-pnl-example/']) {
    assert.equal(canonicalAdminPath(path, '/grdl-pnl/', 'en'), null);
  }
});
