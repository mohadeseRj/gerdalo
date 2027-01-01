import panelMessages from "../dictionaries/fa/panel.json" with { type: "json" };
export type FormPhase='idle'|'loading'|'success'|'error';
export type FormState={phase:FormPhase;message:string};
export const beginSave=():FormState=>({phase:'loading',message:''});
export const saveSucceeded=(message:string):FormState=>({phase:'success',message});
export const saveFailed=(message:string):FormState=>({phase:'error',message});
export function productErrors(value: {
  category_id: number; base_price_toman: number; discount_percent: number;
  translations: Record<string, { name?: string | null }>;
}): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!Object.values(value.translations).some(translation => translation.name?.trim())) {
    errors.translations = panelMessages.catalogValidation.nameRequired;
  }
  if (!Number.isInteger(value.category_id) || value.category_id < 1) errors.category_id = panelMessages.catalogValidation.categoryRequired;
  if (!Number.isSafeInteger(value.base_price_toman) || value.base_price_toman < 0) errors.base_price_toman = panelMessages.catalogValidation.nonNegativeInteger;
  if (!Number.isInteger(value.discount_percent) || value.discount_percent < 0 || value.discount_percent > 100) {
    errors.discount_percent = panelMessages.catalogValidation.percentageRange;
  }
  return errors;
}
export function inventoryErrors(value:{stock:number;reason:string}):Record<string,string>{const errors:Record<string,string>={};if(!Number.isInteger(value.stock)||value.stock<0)errors.stock='nonnegative';if(!value.reason.trim())errors.reason='required';return errors}
export function imageErrors(value: { file: File | null }): Record<string, string> {
  return value.file ? {} : { image: panelMessages.catalogValidation.imageRequired };
}
