/**
 * Build canonical pathname for the current app URL (locale-aware).
 * Uses same config as i18n/routing so locale prefix is handled.
 * Usable from server (e.g. generateMetadata) and client.
 */
import { defaultLocale, localePrefix } from "@/i18n/routing";

export function getSiteOrigin(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "https://example.com").replace(/\/$/, "");
}

/**
 * Returns the pathname for canonical URL (and self-canonical when API returns null).
 * With localePrefix "never", paths never include a locale segment.
 * Non-root paths include a trailing slash to match next.config trailingSlash.
 */
export function getCanonicalPathname(locale: string, pathSegments: string[]): string {
  const joined = pathSegments.filter(Boolean).join("/");
  let path: string;
  if (localePrefix === "never") {
    path = joined ? `/${joined}` : "/";
  } else if (localePrefix === "as-needed" && locale === defaultLocale) {
    path = joined ? `/${joined}` : "/";
  } else {
    path = joined ? `/${locale}/${joined}` : `/${locale}`;
  }
  if (path !== "/" && !path.endsWith("/")) {
    path += "/";
  }
  return path;
}
