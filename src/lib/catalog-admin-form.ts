export type FormPhase='idle'|'loading'|'success'|'error';
export type FormState={phase:FormPhase;message:string};
export const beginSave=():FormState=>({phase:'loading',message:''});
export const saveSucceeded=(message:string):FormState=>({phase:'success',message});
export const saveFailed=(message:string):FormState=>({phase:'error',message});
export function categoryErrors(translations:Record<string,{name?:string|null;slug?:string|null}>,defaultCode:string):Record<string,string>{
  const errors:Record<string,string>={}; const value=translations[defaultCode]||{};
  if(!value.name?.trim()) errors[`translations.${defaultCode}.name`]='required';
  if(!value.slug?.trim()) errors[`translations.${defaultCode}.slug`]='required';
  for(const [locale,item] of Object.entries(translations)) if(Boolean(item.name?.trim())!==Boolean(item.slug?.trim())) errors[`translations.${locale}.slug`]='paired';
  return errors;
}
export function languageErrors(value:{code:string;name:string;direction:string;position:number}):Record<string,string>{
  const errors:Record<string,string>={};
  if(!/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(value.code)) errors.code='format';
  if(!value.name.trim()) errors.name='required';
  if(!['rtl','ltr'].includes(value.direction)) errors.direction='invalid';
  if(!Number.isInteger(value.position)||value.position<0) errors.position='invalid';
  return errors;
}
export function productErrors(value:{category_id:number;base_price_toman:number;discount_percent:number;translations:Record<string,{title?:string|null;slug?:string|null}>},defaultCode:string):Record<string,string>{
  const errors:Record<string,string>={};const item=value.translations[defaultCode]||{};
  if(!item.title?.trim())errors[`translations.${defaultCode}.title`]='required';
  if(!item.slug?.trim())errors[`translations.${defaultCode}.slug`]='required';
  for(const[locale,t]of Object.entries(value.translations))if(Boolean(t.title?.trim())!==Boolean(t.slug?.trim()))errors[`translations.${locale}.slug`]='paired';
  if(!Number.isInteger(value.category_id)||value.category_id<1)errors.category_id='required';
  if(!Number.isSafeInteger(value.base_price_toman)||value.base_price_toman<0)errors.base_price_toman='integer';
  if(!Number.isInteger(value.discount_percent)||value.discount_percent<0||value.discount_percent>100)errors.discount_percent='range';
  return errors;
}
export function inventoryErrors(value:{stock:number;reason:string}):Record<string,string>{const errors:Record<string,string>={};if(!Number.isInteger(value.stock)||value.stock<0)errors.stock='nonnegative';if(!value.reason.trim())errors.reason='required';return errors}
export function imageErrors(value:{file:File|null;alt:Record<string,string>},defaultCode:string):Record<string,string>{const errors:Record<string,string>={};if(!value.file)errors.image='required';if(!value.alt[defaultCode]?.trim())errors[`alt.${defaultCode}`]='required';return errors}
