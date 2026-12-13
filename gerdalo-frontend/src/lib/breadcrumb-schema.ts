import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";

export type BreadcrumbItem = {
  label: string;
  /** App path (e.g. `/blog/`). Used for links and BreadcrumbList schema. */
  href?: string | null;
};

export function breadcrumbHrefToAbsolute(locale: string, href: string): string {
  const segments = href.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  return `${getSiteOrigin()}${getCanonicalPathname(locale, segments)}`;
}

/** Build schema.org BreadcrumbList. Every item should have href for correct absolute URLs. */
export function buildBreadcrumbListJsonLd(locale: string, items: BreadcrumbItem[]) {
  const list = items.filter((item) => item.label?.trim() && item.href);
  if (!list.length) return null;

  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: list.map((item, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: item.label.trim(),
      item: breadcrumbHrefToAbsolute(locale, item.href as string),
    })),
  };
}
