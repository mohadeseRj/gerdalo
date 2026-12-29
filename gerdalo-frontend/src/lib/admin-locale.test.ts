import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canonicalAdminPath, isPanelSignInRewrite } from './admin-locale.ts';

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

test('the internal Persian panel sign-in resolves once and preserves the review destination', () => {
  const page = '/fa/authentication/sign-in/';
  const panel = '/grdl-pnl';
  const review = '/grdl-pnl/reviews/?type=studio';
  assert.equal(isPanelSignInRewrite(page, 'fa', review, panel), true);
  assert.equal(isPanelSignInRewrite(page, 'fa', null, panel), true);
  assert.equal(isPanelSignInRewrite(page, null, review, panel), false);
  assert.equal(isPanelSignInRewrite(page, 'fa', '/account/', panel), false);
  assert.equal(isPanelSignInRewrite('/grdl-pnl/reviews/', 'fa', review, panel), false);
});
