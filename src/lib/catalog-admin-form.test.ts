import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginSave,saveSucceeded,saveFailed,languageErrors,productErrors,inventoryErrors,imageErrors } from './catalog-admin-form.ts';
test('form phases cover loading, successful save and API error',()=>{
  assert.deepEqual(beginSave(),{phase:'loading',message:''});
  assert.deepEqual(saveSucceeded('saved'),{phase:'success',message:'saved'});
  assert.deepEqual(saveFailed('network'),{phase:'error',message:'network'});
});
test('language field validation reports code, name, direction and order independently',()=>{
  assert.deepEqual(languageErrors({code:'EN!',name:'',direction:'side',position:-1}),{code:'format',name:'required',direction:'invalid',position:'invalid'});
});
test('product accepts a name in any language and rejects invalid numeric fields', () => {
  const values = { category_id: 0, base_price_toman: 1.5, discount_percent: 101, translations: { en: { name: 'Title' } } };
  assert.deepEqual(Object.keys(productErrors(values)), ['category_id', 'base_price_toman', 'discount_percent']);
  assert.deepEqual(productErrors({ category_id: 1, base_price_toman: 0, discount_percent: 0, translations: values.translations }), {});
  assert.ok(productErrors({ ...values, translations: {} }).translations);
});
test('inventory form requires a nonnegative integer and an audit reason',()=>{assert.deepEqual(inventoryErrors({stock:-1,reason:' '}),{stock:'nonnegative',reason:'required'});assert.deepEqual(inventoryErrors({stock:3,reason:'counted'}),{})});
test('the image form accepts optional alt text and requires a file', () => {
  assert.deepEqual(Object.keys(imageErrors({ file: null })), ['image']);
  assert.deepEqual(imageErrors({ file: new File(['image'], 'image.webp') }), {});
});
