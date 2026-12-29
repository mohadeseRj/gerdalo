import type { MetadataRoute } from "next";
import { locales, defaultLocale } from "@/i18n/routing";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { blogService } from "@/services/blogService";
import { getDesignerAddresses } from "@/services/designerDirectoryService";
import { fetchSitemapCollections, taxonomyPathname } from "@/lib/catalog-taxonomy-server";
import { fetchActivePublicLocales } from "@/lib/public-languages";
import type { Blog, BlogCategory } from "@/types/blog";

export const revalidate = 3600;

const STATIC_SEGMENTS: string[][] = [
  [],
  ["about"],
  ["contact"],
  ["blog"],
  ["collections"],
];

/** Never emit auth or panel paths — listing them leaks private routes. */
const SITEMAP_BLOCKED_SEGMENT = /^(authentication|login|grdl-pnl|admin|secure|sign-in|sign-up)$/i;

function isPublicSitemapPath(pathSegments: string[]): boolean {
  return !pathSegments.some((segment) => SITEMAP_BLOCKED_SEGMENT.test(segment));
}

function absoluteUrl(locale: string, pathSegments: string[]): string {
  return `${getSiteOrigin()}${getCanonicalPathname(locale, pathSegments)}`;
}

async function fetchAllBlogs(locale: string): Promise<Blog[]> {
  const blogs: Blog[] = [];
  let page = 1;
  let lastPage = 1;
  do {
    try {
      const res = await blogService.list(locale, { page, per_page: 100, indexable: true });
      blogs.push(...(res.data?.data ?? []));
      lastPage = res.data?.last_page ?? 1;
    } catch {
      break;
    }
    page += 1;
  } while (page <= lastPage);
  return blogs;
}

async function fetchAllCategories(locale: string): Promise<BlogCategory[]> {
  const categories: BlogCategory[] = [];
  let page = 1;
  let lastPage = 1;
  do {
    try {
      const res = await blogService.listCategories(locale, { page, per_page: 100 });
      categories.push(...(res.data?.data ?? []));
      lastPage = res.data?.last_page ?? 1;
    } catch {
      break;
    }
    page += 1;
  } while (page <= lastPage);
  return categories;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [];

  for (const locale of locales) {
    for (const segments of STATIC_SEGMENTS) {
      if (!isPublicSitemapPath(segments)) continue;
      entries.push({
        url: absoluteUrl(locale, segments),
        changeFrequency: "weekly",
        priority: segments.length === 0 ? 1 : 0.8,
      });
    }
  }

  const primaryLocale = defaultLocale;
  const [blogsByLocale, categories, collectionsByLocale, designerLocales] = await Promise.all([
    Promise.all(locales.map(locale => fetchAllBlogs(locale))),
    fetchAllCategories(primaryLocale),
    Promise.all(locales.map(async locale => ({ locale, collections: await fetchSitemapCollections(locale) }))),
    fetchActivePublicLocales(),
  ]);

  for (const locale of designerLocales) {
    entries.push({ url: absoluteUrl(locale, ["designers"]), changeFrequency: "weekly", priority: 0.8 });
    for (const slug of await getDesignerAddresses(locale).catch(() => [])) {
      entries.push({ url: absoluteUrl(locale, ["designers", encodeURIComponent(slug)]), changeFrequency: "weekly", priority: 0.7 });
    }
  }

  for (const { locale, collections } of collectionsByLocale) {
    for (const collection of collections) {
      entries.push({
        url: `${getSiteOrigin()}${taxonomyPathname(locale, collection.path)}`,
        lastModified: collection.updated_at ? new Date(collection.updated_at) : undefined,
      });
    }
  }

  for (const [index, locale] of locales.entries()) {
    for (const blog of blogsByLocale[index]) {
      if (!blog.slug) continue;
      const segments = ["blog", blog.slug];
      if (!isPublicSitemapPath(segments)) continue;
      entries.push({
        url: absoluteUrl(locale, segments),
        lastModified: blog.last_modified ? new Date(blog.last_modified) : undefined,
        changeFrequency: "weekly",
        priority: 0.7,
      });
    }
    for (const category of categories) {
      if (!category.slug) continue;
      const segments = ["blog", "category", category.slug];
      if (!isPublicSitemapPath(segments)) continue;
      entries.push({
        url: absoluteUrl(locale, segments),
        lastModified: category.updated_at ? new Date(category.updated_at) : undefined,
        changeFrequency: "weekly",
        priority: 0.6,
      });
    }
  }

  return entries;
}
