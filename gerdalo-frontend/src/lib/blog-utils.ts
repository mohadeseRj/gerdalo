/**
 * Shared helpers for blog UI (dates, category colors).
 */
import type { Blog, BlogCategoryRef } from "@/types/blog";
import { TEAL } from "@/components/website/GerdaloUI";
import { rewriteWordpressMediaHtml, rewriteWordpressMediaUrl } from "@/lib/wordpress-media";

/** Brand accent for category chips */
const CATEGORY_COLOR = TEAL;

export function getCategoryColor(): string {
  return CATEGORY_COLOR;
}

function resolveLocale(locale?: string | null): string {
  if (locale === "fa") return "fa-IR";
  return locale || "en-US";
}

function dateTimeFormatOptions(resolvedLocale: string, withTime: boolean): Intl.DateTimeFormatOptions {
  const isFa = resolvedLocale.startsWith("fa");
  return {
    month: withTime ? "short" : "long",
    day: "numeric",
    year: "numeric",
    ...(withTime ? { hour: "numeric" as const, minute: "2-digit" as const } : {}),
    ...(isFa ? { calendar: "persian" as const } : {}),
  };
}

/** Format published_at or last_modified for display (date only) */
export function formatBlogDate(isoDate: string | null, locale?: string | null): string {
  if (!isoDate) return "";
  try {
    const d = new Date(isoDate);
    const resolved = resolveLocale(locale);
    return d.toLocaleDateString(resolved, dateTimeFormatOptions(resolved, false));
  } catch {
    return "";
  }
}

/** Format ISO date for display with date and time */
export function formatBlogDateTime(isoDate: string | null, locale?: string | null): string {
  if (!isoDate) return "";
  try {
    const d = new Date(isoDate);
    const resolved = resolveLocale(locale);
    return d.toLocaleString(resolved, dateTimeFormatOptions(resolved, true));
  } catch {
    return "";
  }
}

/** Rough read time from body (words / 200 wpm) */
export function estimateReadTime(body: string | null): string {
  if (!body) return "1 min read";
  const text = body.replace(/<[^>]+>/g, " ").trim();
  const words = text ? text.split(/\s+/).length : 0;
  const minutes = Math.max(1, Math.ceil(words / 200));
  return `${minutes} min read`;
}

/** MUI icon name for category (for use with @mui/icons-material) */
const CATEGORY_ICONS: Record<string, string> = {
  infrastructure: "Apartment",
  "market-insights": "ShowChart",
  "industry-trends": "TrendingUp",
  "product-updates": "RocketLaunch",
  "case-studies": "Description",
  default: "Article",
};

export function getCategoryIcon(category: BlogCategoryRef | null): string {
  if (!category?.slug) return CATEGORY_ICONS.default;
  const key = category.slug.toLowerCase();
  return CATEGORY_ICONS[key] ?? CATEGORY_ICONS.default;
}

export function getBlogExcerpt(blog: Blog, maxLength = 160): string {
  const raw = blog.summary || blog.body?.replace(/<[^>]+>/g, " ").trim() || "";
  const text = raw.replace(/\s+/g, " ").trim();
  if (text.length <= maxLength) return text;
  return text.slice(0, maxLength).trim() + "…";
}

export function getBlogImageUrl(
  blog: Pick<Blog, "photo"> | { photo?: Blog["photo"] | string | null } | null | undefined,
): string | null {
  const photo = blog?.photo;
  if (!photo) return null;
  const url = typeof photo === "string" ? photo : photo.url;
  return rewriteWordpressMediaUrl(url || null);
}

export type BlogTocItem = {
  id: string;
  title: string;
  level?: number;
};

const stripTags = (value: string): string => value.replace(/<[^>]+>/g, " ");

const decodeBasicEntities = (value: string): string =>
  value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'");

export function getBlogPlainText(htmlOrText?: string | null): string {
  if (!htmlOrText) return "";
  return decodeBasicEntities(stripTags(htmlOrText)).replace(/\s+/g, " ").trim();
}

export function slugifyHeading(value: string): string {
  return (
    getBlogPlainText(value)
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-") || "section"
  );
}

export function buildBlogToc(html?: string | null): BlogTocItem[] {
  if (!html) return [];
  const seen = new Map<string, number>();
  const toc: BlogTocItem[] = [];

  html.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi, (_match, attrs: string, content: string) => {
    const existingId = attrs.match(/\sid\s*=\s*["']([^"']+)["']/i)?.[1];
    const title = getBlogPlainText(content);
    if (!title) return "";

    const baseId = existingId || slugifyHeading(title);
    const count = seen.get(baseId) || 0;
    seen.set(baseId, count + 1);

    toc.push({
      id: count === 0 ? baseId : `${baseId}-${count + 1}`,
      title,
    });

    return "";
  });

  return toc;
}

function wrapBlogTables(html: string): string {
  return html.replace(/<table\b[\s\S]*?<\/table>/gi, (table, offset: number) => {
    const before = html.slice(Math.max(0, offset - 120), offset);
    if (/<div\b[^>]*\btableWrapper\b[^>]*>\s*$/i.test(before)) {
      return table;
    }
    return `<div class="tableWrapper" tabindex="0">${table}</div>`;
  });
}

export function addBlogHeadingIds(html?: string | null, hasServerToc = false): string {
  if (!html) return "";
  const prepared = rewriteWordpressMediaHtml(html);
  if (hasServerToc) return wrapBlogTables(prepared);
  const seen = new Map<string, number>();

  const withHeadingIds = prepared.replace(/<h2\b([^>]*)>([\s\S]*?)<\/h2>/gi, (match, attrs: string, content: string) => {
    const existingId = attrs.match(/\sid\s*=\s*["']([^"']+)["']/i)?.[1];
    const title = getBlogPlainText(content);
    if (!title) return match;

    const baseId = existingId || slugifyHeading(title);
    const count = seen.get(baseId) || 0;
    seen.set(baseId, count + 1);
    const id = count === 0 ? baseId : `${baseId}-${count + 1}`;

    if (existingId) {
      return `<h2${attrs}>${content}</h2>`;
    }

    return `<h2${attrs} id="${id}">${content}</h2>`;
  });

  return wrapBlogTables(withHeadingIds);
}
