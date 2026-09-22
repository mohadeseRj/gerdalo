/**
 * Media API – api/{lang}/v1/media
 */
import apiClient from "@/lib/api-client";

const BASE = (locale: string) => `/${locale}/v1/media`;

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export interface MediaItem {
  id: number;
  url: string;
  width?: number;
  height?: number;
  size_kb?: number;
}

export const mediaService = {
  async upload(locale: string, file: File): Promise<MediaItem> {
    const form = new FormData();
    form.append("file", file);
    const res = await apiClient<ApiResponse<MediaItem>>(`${BASE(locale)}/upload`, {
      method: "POST",
      body: form,
      requiresAuth: true,
    });
    return res.data;
  },
};
