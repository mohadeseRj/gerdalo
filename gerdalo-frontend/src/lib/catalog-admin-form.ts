export type FormPhase='idle'|'loading'|'success'|'error';
export type FormState={phase:FormPhase;message:string};
export const beginSave=():FormState=>({phase:'loading',message:''});
export const saveSucceeded=(message:string):FormState=>({phase:'success',message});
export const saveFailed=(message:string):FormState=>({phase:'error',message});
export function languageErrors(value:{code:string;name:string;direction:string;position:number}):Record<string,string>{
  const errors:Record<string,string>={};
  if(!/^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(value.code)) errors.code='format';
  if(!value.name.trim()) errors.name='required';
  if(!['rtl','ltr'].includes(value.direction)) errors.direction='invalid';
  if(!Number.isInteger(value.position)||value.position<0) errors.position='invalid';
  return errors;
}
export function productErrors(value: {
  category_id: number; base_price_toman: number; discount_percent: number;
  translations: Record<string, { name?: string | null }>;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!Object.values(value.translations).some(translation => translation.name?.trim())) {
    errors.translations = 'نام را در دست‌کم یک زبان وارد کنید.';
  }
  if (!Number.isInteger(value.category_id) || value.category_id < 1) errors.category_id = 'دسته را انتخاب کنید.';
  if (!Number.isSafeInteger(value.base_price_toman) || value.base_price_toman < 0) errors.base_price_toman = 'عدد صحیح نامنفی وارد کنید.';
  if (!Number.isInteger(value.discount_percent) || value.discount_percent < 0 || value.discount_percent > 100) {
    errors.discount_percent = 'درصد باید عددی صحیح بین صفر و صد باشد.';
  }
  return errors;
}
export function inventoryErrors(value:{stock:number;reason:string}):Record<string,string>{const errors:Record<string,string>={};if(!Number.isInteger(value.stock)||value.stock<0)errors.stock='nonnegative';if(!value.reason.trim())errors.reason='required';return errors}
export function imageErrors(value: { file: File | null }): Record<string, string> {
  return value.file ? {} : { image: 'تصویر را انتخاب کنید.' };
}
