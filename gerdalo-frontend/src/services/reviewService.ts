import apiClient, { ApiError } from '@/lib/api-client';
import { productApiPath } from '@/lib/product-locale';
import { authService } from '@/services/auth.service';

export type SubjectType = 'ready' | 'raw';
export type PublicReview = {
  id: number; name: string; date: string; rating: number; color: string | null; size: string | null; body: string | null; images: string[];
};
export type ReviewPage = {
  summary: {
    count: number; average: number | null;
    stars: { stars: number; count: number; percent: number }[];
    photos: { url: string; review: PublicReview }[];
  };
  total: number; data: PublicReview[];
};
export type ReviewSort = 'newest' | 'highest' | 'lowest';
export type Question = { id: number; body: string; answer: string; date: string };
export type ReviewItem = {
  type: SubjectType; item: number; name: string; slug: string | null; image: string | null; color: string | null; size: string | null;
};
export type MyReview = ReviewItem & {
  id: number; rating: number; body: string | null; images: string[]; status: 'pending' | 'published' | 'rejected';
  reason: string | null; version: number; published: boolean; can_delete: boolean; date: string;
};
export type MyQuestion = ReviewItem & { id: number; body: string; answer: string | null; status: 'pending' | 'published' | 'hidden'; date: string };
export type MyFeedback = { waiting: (ReviewItem & { order: number })[]; reviews: MyReview[]; questions: MyQuestion[] };

const account = (locale: string) => `/${locale}/v1/account`;
const open = { publicRequest: true, disable401Redirect: true, cache: 'no-store' } as const;
const own = { requiresAuth: true, cache: 'no-store' } as const;

export const reviewService = {
  published(locale: string, type: SubjectType, id: number, params: URLSearchParams, signal: AbortSignal) {
    return apiClient<ReviewPage>(productApiPath(`catalog-reviews/${type}/${id}`, locale, params), { ...open, signal });
  },
  questions(locale: string, type: SubjectType, id: number, params: URLSearchParams, signal: AbortSignal) {
    return apiClient<{ total: number; data: Question[] }>(productApiPath(`catalog-questions/${type}/${id}`, locale, params), { ...open, signal });
  },
  mine(locale: string, signal: AbortSignal) {
    return apiClient<MyFeedback>(`${account(locale)}/reviews`, { ...own, signal });
  },
  state(locale: string, type: SubjectType, id: number, signal: AbortSignal) {
    return apiClient<{ can_review: boolean; review: MyReview | null }>(`${account(locale)}/reviews/state/${type}/${id}`,
      { ...own, signal, disable401Redirect: true });
  },
  submit(locale: string, type: SubjectType, id: number, form: FormData) {
    return apiClient<{ id: number }>(`${account(locale)}/reviews/${type}/${id}`, { ...own, method: 'POST', body: form });
  },
  remove(locale: string, id: number) {
    return apiClient<void>(`${account(locale)}/reviews/${id}`, { ...own, method: 'DELETE' });
  },
  ask(locale: string, type: SubjectType, id: number, body: string, request_id: string) {
    return apiClient<{ id: number }>(`${account(locale)}/questions/${type}/${id}`,
      { ...own, method: 'POST', body: JSON.stringify({ body, request_id }) });
  },
  removeQuestion(locale: string, id: number) {
    return apiClient<void>(`${account(locale)}/questions/${id}`, { ...own, method: 'DELETE' });
  },
  imagePath(locale: string, review: number, image: string) {
    return `${account(locale)}/reviews/${review}/images/${image}`;
  },
  /** A picture that needs the signed-in user, as a local address for an <img>. */
  async privateImage(path: string, signal: AbortSignal) {
    const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
    const response = await fetch(api + path, { headers: { Authorization: 'Bearer ' + authService.getToken() }, cache: 'no-store', signal });
    if (!response.ok) throw new ApiError(response.status, 'image');
    return URL.createObjectURL(await response.blob());
  },
};
