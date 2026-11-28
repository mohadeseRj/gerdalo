import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginSave,saveSucceeded,saveFailed,categoryErrors,languageErrors,productErrors,inventoryErrors,imageErrors } from './catalog-admin-form.ts';
test('form phases cover loading, successful save and API error',()=>{
  assert.deepEqual(beginSave(),{phase:'loading',message:''});
  assert.deepEqual(saveSucceeded('saved'),{phase:'success',message:'saved'});
  assert.deepEqual(saveFailed('network'),{phase:'error',message:'network'});
});
test('translated category errors stay attached to the exact locale field',()=>{
  assert.deepEqual(categoryErrors({fa:{name:'',slug:''},en:{name:'English',slug:''}},'fa'),{
    'translations.fa.name':'required','translations.fa.slug':'required','translations.en.slug':'paired',
  });
  assert.deepEqual(categoryErrors({fa:{name:'فارسی',slug:'fa'},en:{name:'',slug:''}},'fa'),{});
});
test('language field validation reports code, name, direction and order independently',()=>{
  assert.deepEqual(languageErrors({code:'EN!',name:'',direction:'side',position:-1}),{code:'format',name:'required',direction:'invalid',position:'invalid'});
});
test('product errors remain attached to translated and numeric fields',()=>{assert.deepEqual(productErrors({category_id:0,base_price_toman:1.5,discount_percent:101,translations:{fa:{title:'',slug:''},en:{title:'Title',slug:''}}},'fa'),{'translations.fa.title':'required','translations.fa.slug':'required','translations.en.slug':'paired',category_id:'required',base_price_toman:'integer',discount_percent:'range'})});
test('inventory form requires a nonnegative integer and an audit reason',()=>{assert.deepEqual(inventoryErrors({stock:-1,reason:' '}),{stock:'nonnegative',reason:'required'});assert.deepEqual(inventoryErrors({stock:3,reason:'counted'}),{})});
test('image form attaches missing file and alt errors to controls',()=>{assert.deepEqual(imageErrors({file:null,alt:{fa:'',en:'View'}},'fa'),{image:'required','alt.fa':'required'})});
