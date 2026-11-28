import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beginSave,saveSucceeded,saveFailed,categoryErrors,languageErrors } from './catalog-admin-form.ts';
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
