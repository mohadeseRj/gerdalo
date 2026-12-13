const WP_MEDIA_PATH = "/wp-content/";

function decodePathname(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

function rewriteAbsoluteWordpressMediaUrl(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;

  const absolute = value.startsWith("//") ? `https:${value}` : value;
  if (!/^https?:\/\//i.test(absolute)) return null;

  try {
    const parsed = new URL(absolute);
    const pathname = decodePathname(parsed.pathname);
    if (!pathname.startsWith(WP_MEDIA_PATH)) return null;
    return `${pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

export function rewriteWordpressMediaUrl(url?: string | null): string | null {
  if (!url) return null;
  const rewritten = rewriteAbsoluteWordpressMediaUrl(url);
  return rewritten ?? url;
}

function rewriteSrcset(srcset: string): string {
  return srcset
    .split(",")
    .map((entry) => {
      const part = entry.trim();
      if (!part) return part;
      const separator = part.search(/\s/);
      const url = separator === -1 ? part : part.slice(0, separator);
      const descriptor = separator === -1 ? "" : part.slice(separator);
      return `${rewriteWordpressMediaUrl(url) ?? url}${descriptor}`;
    })
    .join(", ");
}

export function rewriteWordpressMediaHtml(html?: string | null): string {
  if (!html || !html.includes("wp-content")) return html || "";

  const withUrls = html.replace(
    /((?:src|href|poster|data-src|data-lazy-src)\s*=\s*)(["'])(.*?)\2/gi,
    (match, attr: string, quote: string, url: string) => {
      const rewritten = rewriteAbsoluteWordpressMediaUrl(url);
      if (!rewritten) return match;
      return `${attr}${quote}${rewritten}${quote}`;
    },
  );

  return withUrls.replace(
    /(srcset\s*=\s*)(["'])(.*?)\2/gi,
    (match, attr: string, quote: string, srcset: string) => {
      if (!srcset.includes("wp-content")) return match;
      return `${attr}${quote}${rewriteSrcset(srcset)}${quote}`;
    },
  );
}

export function isStaticPublicAssetPath(pathname: string): boolean {
  const path = (pathname || "/").split("?")[0].split("#")[0] || "/";
  if (
    path.startsWith("/wp-content/") ||
    path.startsWith("/images/") ||
    path.startsWith("/fonts/") ||
    path === "/favicon.ico" ||
    path === "/logo.png" ||
    path === "/logo-fl.png" ||
    path === "/robots.txt" ||
    path === "/sitemap.xml"
  ) {
    return true;
  }
  return /\.(?:avif|bmp|gif|ico|jpeg|jpg|mp3|mp4|ogg|pdf|png|svg|ttf|wav|webm|webp|woff2?)$/i.test(path);
}
