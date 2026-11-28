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
