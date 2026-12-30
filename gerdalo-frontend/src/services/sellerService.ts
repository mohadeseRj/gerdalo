import apiClient, { ApiError } from '@/lib/api-client';
import { authService } from './auth.service';
import type { DesignerCard } from './designerDirectoryService';
import type { DesignerStatus } from './designerService';

export type Lesson = { title: string; description: string; url: string };
export type GuideText = {
  cta?: string; how?: string; why?: string; faq?: string; designers?: string; seeAll?: string;
  lessons?: Lesson[]; title: string; intro: string; steps: string[]; benefits: string[]; questions: string[]; answers: string[]; terms?: string };
export type Guide = {
  guide: GuideText | null; version: number; terms: string | null; fee: number; translated: boolean;
  cards: (DesignerCard & { specialties?: string[] })[];
};
export type Fields = Record<string, string | number | boolean | string[] | null | undefined>;
export type FormState = {
  status: DesignerStatus | null; reason: string | null; reviewer: string | null; phone: string;
  locked: string[]; fields: Fields; revision: number; step: number; completed: number;
  expires: string | null; submitted: string | null; welcome: boolean;
  has_form: boolean;
  legacy?: { experience?: string; plans?: string; portfolio?: string } | null;
};
export const sellerEndpoint = (locale: string) => '/' + locale + '/v1/account/seller-application';
export const adminEndpoint = '/v1/admin/designers';
export const auth = { requiresAuth: true, cache: 'no-store', disable401Redirect: true } as const;

export async function picture(path: string) {
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const response = await fetch(api + path, { headers: { Authorization: 'Bearer ' + authService.getToken() }, cache: 'no-store' });
  if (!response.ok) throw new ApiError(response.status, 'file_invalid');
  return URL.createObjectURL(await response.blob());
}

export function uploadPicture(endpoint: string, kind: string, file: File, progress: (value: number) => void) {
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api') + endpoint + '/files');
    xhr.setRequestHeader('Authorization', 'Bearer ' + authService.getToken());
    xhr.setRequestHeader('X-File-Kind', kind);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = e => { if (e.lengthComputable) progress(Math.round(e.loaded / e.total * 100)); };
    xhr.onload = () => {
      if (xhr.status === 201) resolve(JSON.parse(xhr.responseText).id);
      else reject(new ApiError(xhr.status, 'file_invalid'));
    };
    xhr.onerror = () => reject(new ApiError(0, 'error'));
    xhr.send(file);
  });
}

export function sellerGuide(locale: string) {
  return apiClient<Guide>('/v1/seller-guide?locale=' + locale, { publicRequest: true, cache: 'no-store' });
}
