/**
 * Build Next.js Metadata and Open Graph from SEO API data.
 * Used by generateMetadata on public website pages.
 */
import type { Metadata } from "next";
import type { SEOPageData } from "@/types/seo";
import { seoService, type SEOPageKey, NON_INDEXABLE_SEO_PAGES } from "@/services/seoService";
import { fetchSiteSettings } from "@/lib/site-settings-server";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { resolveFaviconSrc } from "@/lib/branding";
import { rewriteWordpressMediaUrl } from "@/lib/wordpress-media";
import { locales, defaultLocale } from "@/i18n/routing";

export interface GetSEOMetadataOptions {
  slug?: string;
  id?: number;
}

function getPathSegmentsForPage(pageKey: SEOPageKey, options?: GetSEOMetadataOptions): string[] {
  switch (pageKey) {
    case "homepage":
      return [];
    case "about":
      return ["about"];
    case "contact":
      return ["contact"];
    case "blog-parent":
      return ["blog"];
    case "blog-category":
      return options?.slug ? ["blog", "category", options.slug] : ["blog", "category"];
    case "blog-post":
      return options?.slug ? ["blog", options.slug] : ["blog"];
    case "author":
      return options?.slug ? ["author", options.slug] : ["author"];
    case "sign-in":
      return ["authentication", "sign-in"];
    case "forgot-password":
      return ["authentication", "forgot-password"];
    case "reset-password":
      return ["authentication", "reset-password"];
    case "confirm-email":
      return ["authentication", "confirm-email"];
    default:
      return [];
  }
}

function buildLanguageAlternates(
  origin: string,
  pathSegments: string[]
): Record<string, string> | undefined {
  if (!origin) return undefined;
  const languages: Record<string, string> = {};
  for (const loc of locales) {
    languages[loc] = `${origin}${getCanonicalPathname(loc, pathSegments)}`;
  }
  languages["x-default"] = `${origin}${getCanonicalPathname(defaultLocale, pathSegments)}`;
  return languages;
}

/**
 * Fetches SEO data for the given page and returns Next.js Metadata.
 * If the page SEO API fails, returns metadata with only the site name (from GET /seo/settings).
 * When canonical_url is null, uses self-canonical (current page URL) via getCanonicalPathname (locale-aware).
 */
export async function getSEOMetadata(locale: string, pageKey: SEOPageKey, options?: GetSEOMetadataOptions): Promise<Metadata> {
  const origin = getSiteOrigin();
  const pathSegments = getPathSegmentsForPage(pageKey, options);
  const pathname = getCanonicalPathname(locale, pathSegments);
  const selfCanonical = origin ? `${origin}${pathname}` : undefined;
  const data = await seoService.getPageSEO(locale, pageKey, options);
  const languages = pageKey === "blog-post" ? undefined : buildLanguageAlternates(origin, pathSegments);
  if (data) {
    const articleUrl = pageKey === "blog-post" && data.entity_slug
      ? `${origin}${getCanonicalPathname(locale, ["blog", data.entity_slug])}`
      : selfCanonical;
    const metadata = buildMetadataFromSEO(data, articleUrl, languages);
    if (pageKey === "blog-post") {
      const image = rewriteWordpressMediaUrl(data.og_image);
      metadata.openGraph = {
        type: data.og_type ?? "article",
        title: data.og_title || data.seo_title,
        description: data.og_description || data.seo_description || undefined,
        url: data.og_url || data.canonical_url || articleUrl,
        images: image ? [new URL(image, origin).href] : undefined,
        locale: locale === "fa" ? "fa_IR" : "en_US",
      };
    }
    if (NON_INDEXABLE_SEO_PAGES.has(pageKey)) {
      metadata.robots = { index: false, follow: false };
    }
    return metadata;
  }

  const settings = await fetchSiteSettings(locale);
  const sitename = settings?.sitename?.trim() || "";
  const description = settings?.site_description?.trim() || undefined;
  const indexable = !NON_INDEXABLE_SEO_PAGES.has(pageKey) && settings?.default_indexable !== false;
  const fallback: Metadata = {
    title: sitename ? { absolute: sitename } : undefined,
    description,
    icons: {
      icon: resolveFaviconSrc(settings?.favicon?.url),
    },
    robots: indexable
      ? { index: true, follow: true }
      : { index: false, follow: false },
    openGraph: {
      title: sitename || undefined,
      description,
      type: "website",
    },
  };
  if (selfCanonical || languages) {
    fallback.alternates = {
      ...(selfCanonical ? { canonical: selfCanonical } : {}),
      ...(languages ? { languages } : {}),
    };
  }
  return fallback;
}

/**
 * Build Metadata object from API SEO data.
 * When API has no canonical_url, uses selfCanonical (current page URL) if provided.
 */
export function buildMetadataFromSEO(
  data: SEOPageData,
  selfCanonical?: string,
  languages?: Record<string, string>
): Metadata {
  const robots = robotsFromIndexability(data.is_indexable);

  const title = data.include_sitename ? data.seo_title : (data.seo_title_raw ?? data.seo_title);

  const metadata: Metadata = {
    title: { absolute: title },
    description: data.seo_description ?? undefined,
    icons: {
      icon: resolveFaviconSrc(data.settings?.favicon?.url),
    },
    robots,
    openGraph: {
      title,
      description: data.seo_description ?? undefined,
      type: "website",
    },
  };

  const canonical = data.canonical_url ?? selfCanonical;
  if (canonical || languages) {
    metadata.alternates = {
      ...(canonical ? { canonical } : {}),
      ...(languages ? { languages } : {}),
    };
  }

  return metadata;
}

export function robotsFromIndexability(indexable: boolean): Metadata['robots'] {
  return { index: indexable, follow: indexable };
}
