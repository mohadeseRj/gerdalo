export interface SEORedirectRule {
  id?: number;
  old_url: string;
  new_url: string;
  code: number;
}

function safeDecode(value: string): string {
  let current = value;
  for (let i = 0; i < 2; i++) {
    try {
      const decoded = decodeURIComponent(current);
      if (decoded === current) break;
      current = decoded;
    } catch {
      break;
    }
  }
  return current;
}

function extractPathname(urlOrPath: string): string {
  const raw = (urlOrPath || "").trim();
  if (!raw) return "/";

  const absolute = raw.startsWith("//") ? `https:${raw}` : raw;
  if (/^https?:\/\//i.test(absolute)) {
    try {
      const pathname = new URL(absolute).pathname || "/";
      return pathname;
    } catch {
      // fall through to path handling
    }
  }

  const path = raw.split("?")[0].split("#")[0] || "/";
  return path.startsWith("/") ? path : `/${path}`;
}

export function normalizeRedirectPath(urlOrPath: string): string {
  let path = safeDecode(extractPathname(urlOrPath)).normalize("NFC");
  if (!path.startsWith("/")) path = `/${path}`;
  path = path.replace(/\/{2,}/g, "/");
  if (path.length > 1 && path.endsWith("/")) {
    path = path.slice(0, -1);
  }
  return path || "/";
}

export function toStoredRedirectPath(urlOrPath: string): string {
  return normalizeRedirectPath(urlOrPath);
}

function withTrailingSlash(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.endsWith("/") ? pathname : `${pathname}/`;
}

function isBlockedAbsolute(raw: string): boolean {
  if (raw.startsWith("//")) return true;
  if (/^[a-zA-Z][a-zA-Z+.-]*:/.test(raw) && !/^https?:\/\//i.test(raw)) return true;
  return false;
}

export function buildRedirectLocation(newUrl: string, requestUrl: string): URL | null {
  const raw = (newUrl || "").trim();
  if (!raw || isBlockedAbsolute(raw)) return null;

  try {
    const dest =
      /^https?:\/\//i.test(raw) ? new URL(raw) : new URL(raw.startsWith("/") ? raw : `/${raw}`, requestUrl);
    dest.pathname = withTrailingSlash(dest.pathname);
    return dest;
  } catch {
    return null;
  }
}

export function toRedirectHref(newUrl: string): string | null {
  const raw = (newUrl || "").trim();
  if (!raw || isBlockedAbsolute(raw)) return null;

  if (/^https?:\/\//i.test(raw)) {
    try {
      const dest = new URL(raw);
      dest.pathname = withTrailingSlash(dest.pathname);
      return dest.toString();
    } catch {
      return null;
    }
  }

  const [pathPart, queryPart] = raw.split("?");
  const path = withTrailingSlash(pathPart.startsWith("/") ? pathPart : `/${pathPart}`);
  return queryPart ? `${path}?${queryPart}` : path;
}

export function findSEORedirect(
  requestPath: string,
  rules: SEORedirectRule[],
  requestUrl?: string
): SEORedirectRule | null {
  const first = matchRedirect(requestPath, rules, requestUrl);
  if (!first || !requestUrl) return first;

  const origin = new URL(requestUrl).origin;
  const seen = new Set([normalizeRedirectPath(requestPath)]);
  let rule: SEORedirectRule | null = first;
  let currentUrl = requestUrl;
  while (rule) {
    const destination = buildRedirectLocation(rule.new_url, currentUrl);
    if (!destination || destination.origin !== origin) return first;
    const path = normalizeRedirectPath(destination.pathname);
    if (seen.has(path)) return null;
    seen.add(path);
    currentUrl = destination.href;
    rule = matchRedirect(path, rules, currentUrl);
  }
  return first;
}

function matchRedirect(
  requestPath: string,
  rules: SEORedirectRule[],
  requestUrl?: string,
): SEORedirectRule | null {
  const incoming = normalizeRedirectPath(requestPath);
  if (!incoming || incoming === "/") return null;

  for (const rule of rules) {
    if (normalizeRedirectPath(rule.old_url) !== incoming) continue;

    const dest = requestUrl
      ? buildRedirectLocation(rule.new_url, requestUrl)
      : null;
    const destPath = dest
      ? normalizeRedirectPath(dest.pathname)
      : normalizeRedirectPath(rule.new_url);

    if (destPath === incoming) {
      if (!dest || !requestUrl) continue;
      try {
        if (dest.origin === new URL(requestUrl).origin) continue;
      } catch {
        continue;
      }
    }

    if (!toRedirectHref(rule.new_url)) continue;
    return rule;
  }

  return null;
}

export function redirectStatus(code: number): 301 | 302 | 307 | 308 {
  if (code === 301 || code === 302 || code === 307 || code === 308) return code;
  return 308;
}
