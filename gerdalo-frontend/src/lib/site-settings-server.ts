import { seoService } from "@/services/seoService";
import { cache } from "react";
import { pageService } from "@/services/pageService";
import type { SEOSettings } from "@/types/seo";
import type { Page } from "@/types/page";
import { ApiError } from "@/lib/api-client";

export const fetchSiteSettings = cache((locale: string): Promise<SEOSettings | null> => seoService.getSettings(locale));

export async function fetchPageBySlug(locale: string, slug: string): Promise<Page | null> {
  try {
    const response = await pageService.getBySlug(locale, slug);
    return response?.data ?? null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}
