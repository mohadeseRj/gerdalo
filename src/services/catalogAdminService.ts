import apiClient from '@/lib/api-client';

export type AdminLanguage = { code: string; name: string; direction: 'rtl'|'ltr'; is_active: boolean; is_default: boolean; position: number };
export type CategoryTranslation = { name?: string|null; slug?: string|null; description?: string|null; print_description?: string|null };
export type AdminCategory = { id: number; is_active: boolean; position: number; translations: Record<string, CategoryTranslation> };
export type CategoryPayload = { is_active: boolean; position: number; translations: Record<string, CategoryTranslation> };
export type CategoryList = { languages: AdminLanguage[]; categories: { data: AdminCategory[]; current_page: number; last_page: number; total: number; per_page: number } };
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
};
