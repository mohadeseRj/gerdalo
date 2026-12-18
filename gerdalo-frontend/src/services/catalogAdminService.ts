import apiClient from '@/lib/api-client';
import type { AttributeValue, CategoryFilterEntry } from '@/services/catalogAttributesService';
import type { CatalogTranslation, Completeness, PublicationStatus, Translations } from '@/lib/catalog-publication-form';

export type AdminLanguage = { code: string; name: string; direction: 'rtl'|'ltr'; is_active: boolean; is_default: boolean; position: number };
export type AdminCategory = { id: number; is_active: boolean; position: number; version: number; published_at: string | null; translations: Translations; translation_completeness: Completeness };
export type CategoryPayload = { is_active: boolean; position: number; version?: number; published_at?: string | null; translations: Translations; filter_entries?: CategoryFilterEntry[] };
export type CategoryList = { languages: AdminLanguage[]; categories: { data: AdminCategory[]; current_page: number; last_page: number; total: number; per_page: number } };
export type AdminProductStatus = 'draft' | 'pending' | 'published' | 'rejected' | 'inactive';
export type AdminProduct={id:number;product_model_id:number;category_id:number;product_type:string|null;review_status:string|null;base_price_toman:number;discount_percent:number;status:'draft'|'published'|'inactive';published_at:string|null;version:number;translations:Translations;translation_completeness:Completeness;attributes?:AttributeValue[];is_composed:boolean;display_status:AdminProductStatus;display_stock:number;display_price:number;photo:string|null;designer_id:number|null};
export type ProductPayload={category_id:number;product_type?:string|null;base_price_toman:number;discount_percent:number;status:AdminProduct['status'];published_at:string|null;version?:number;translations:Translations;attributes?:AttributeValue[]};
export type CategoryOption = Pick<AdminCategory,'id'|'translations'|'is_active'|'published_at'>;
export type ProductList={languages:AdminLanguage[];categories:CategoryOption[];products:{data:AdminProduct[];current_page:number;last_page:number;total:number;per_page:number};counts:Partial<Record<AdminProductStatus,number>>;designers:{id:number;name:string}[]};
export type CatalogResource = 'products' | 'categories';
export type VersionedItem = { id: number; version: number };
export type BulkResult = (VersionedItem & { ok: true; translation: CatalogTranslation }) |
  { ok: false; id: number; status: number; errors?: Record<string, string[]> };
export type VariantTranslation={color?:string|null;size?:string|null;model?:string|null};
export type AdminVariant={id:number;product_model_id:number;sku:string;price_toman:number;stock:number;is_active:boolean;version:number;color:string|null;size:string|null;translations:Record<string,VariantTranslation>};
export type VariantPayload={product_model_id?:number;sku:string;price_toman:number;stock?:number;is_active:boolean;reason?:string;version?:number;color_key?:string|null;size_key?:string|null;translations:Record<string,VariantTranslation>};
export type VariantChoice = { key: string; labels: Record<string, string>; swatch: string | null };
export type VariantChoices = Record<'color' | 'size', VariantChoice[]>;
export type InventoryChange={id:number;before:number;after:number;delta:number;reason:string;first_name?:string;last_name?:string;email?:string;created_at:string};
export type AdminProductImage={id:number;url:string;thumbnail_url:string;is_primary:boolean;position:number;width:number;height:number;size_bytes:number;mime_type:string;translations:Record<string,{alt?:string|null}>};
const BASE='/v1/admin/catalog';

export const catalogAdminService = {
  categories(params=new URLSearchParams()) { return apiClient<CategoryList>(`${BASE}/categories?${params}`, { requiresAuth:true }); },
  category(id:number) { return apiClient<{languages:AdminLanguage[];category:AdminCategory}>(`${BASE}/categories/${id}`, { requiresAuth:true }); },
  createCategory(data:CategoryPayload) { return apiClient<AdminCategory>(`${BASE}/categories`, { method:'POST', body:JSON.stringify(data), requiresAuth:true }); },
  updateCategory(id:number,data:CategoryPayload) { return apiClient<AdminCategory>(`${BASE}/categories/${id}`, { method:'PUT', body:JSON.stringify(data), requiresAuth:true }); },
  languages() { return apiClient<AdminLanguage[]>(`${BASE}/languages`, { requiresAuth:true }); },
  createLanguage(data:Omit<AdminLanguage,'is_default'>&{is_default?:boolean}) { return apiClient<AdminLanguage>(`${BASE}/languages`, { method:'POST', body:JSON.stringify(data), requiresAuth:true }); },
  updateLanguage(code:string,data:AdminLanguage) { return apiClient<AdminLanguage>(`${BASE}/languages/${encodeURIComponent(code)}`, { method:'PUT', body:JSON.stringify(data), requiresAuth:true }); },
  setDefaultLanguage(code:string) { return apiClient<AdminLanguage>(`${BASE}/languages/${encodeURIComponent(code)}/default`, { method:'POST', requiresAuth:true }); },
  products(params=new URLSearchParams()){return apiClient<ProductList>(`${BASE}/products?${params}`,{requiresAuth:true})},
  product(id:number){return apiClient<{languages:AdminLanguage[];categories:CategoryOption[];product:AdminProduct}>(`${BASE}/products/${id}`,{requiresAuth:true})},
  reviewProduct(id: number, version: number, action: 'approve-and-publish' | 'reject', reason?: string) {
    return apiClient(`/v1/admin/designer-products/${id}/${action}`, {
      requiresAuth: true, method: 'POST', body: JSON.stringify({ version, reason }),
    });
  },
  bulkPublication(resource: CatalogResource, locale: string, status: PublicationStatus, items: VersionedItem[]) {
    return apiClient<{ locale: string; results: BulkResult[] }>(`${BASE}/${resource}/translation-publication`, {
      method: 'POST', requiresAuth: true, body: JSON.stringify({ locale, status, items }),
    });
  },
  createProduct(data:ProductPayload){return apiClient<AdminProduct>(`${BASE}/products`,{method:'POST',body:JSON.stringify(data),requiresAuth:true})},
  updateProduct(id:number,data:ProductPayload){return apiClient<AdminProduct>(`${BASE}/products/${id}`,{method:'PUT',body:JSON.stringify(data),requiresAuth:true})},
  variants(productId:number){return apiClient<{languages:AdminLanguage[];variants:AdminVariant[];choices:VariantChoices}>(`${BASE}/products/${productId}/variants`,{requiresAuth:true})},
  createVariant(data:VariantPayload){return apiClient<AdminVariant>('/v1/admin/variants',{method:'POST',body:JSON.stringify(data),requiresAuth:true})},
  updateVariant(id:number,data:VariantPayload){return apiClient<AdminVariant>(`/v1/admin/variants/${id}`,{method:'PUT',body:JSON.stringify(data),requiresAuth:true})},
  adjustInventory(id:number,data:{stock:number;reason:string;version:number}){return apiClient<AdminVariant>(`/v1/admin/variants/${id}/inventory`,{method:'POST',body:JSON.stringify(data),requiresAuth:true})},
  inventoryHistory(id:number){return apiClient<InventoryChange[]>(`/v1/admin/variants/${id}/inventory-history`,{requiresAuth:true})},
  images(productId:number){return apiClient<{languages:AdminLanguage[];images:AdminProductImage[]}>(`${BASE}/products/${productId}/images`,{requiresAuth:true})},
  createImage(productId:number,data:FormData){return apiClient<AdminProductImage>(`${BASE}/products/${productId}/images`,{method:'POST',body:data,requiresAuth:true})},
  replaceImage(id:number,data:FormData){return apiClient<AdminProductImage>(`${BASE}/images/${id}/replace`,{method:'POST',body:data,requiresAuth:true})},
  reorderImages(productId:number,data:{items:Array<{id:number;position:number}>;primary_id:number|null}){return apiClient<AdminProductImage[]>(`${BASE}/products/${productId}/images/order`,{method:'PUT',body:JSON.stringify(data),requiresAuth:true})},
  deleteImage(id:number){return apiClient<void>(`${BASE}/images/${id}`,{method:'DELETE',requiresAuth:true})},
};
