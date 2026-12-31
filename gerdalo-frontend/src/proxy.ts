import { studioPath } from "@/lib/studio-path";
import { canonicalAdminPath, isPanelSignInRewrite } from "@/lib/admin-locale";
import createMiddleware from "next-intl/middleware";
import { routing, locales as supportedLocales, defaultLocale } from "@/i18n/routing";
import { NextRequest, NextResponse } from "next/server";
import { jwtDecode, JwtPayload } from "jwt-decode";
import {
  SIGN_IN_PATH,
  PANEL_SIGN_IN_PATH,
  AUTH_ROUTES,
  WEBSITE_DASHBOARD_BASE,
  STUDIO_BASE,
  DESIGNER_SIGN_IN_PATH,
  DESIGNER_REGISTER_PATH,
  MARKETPLACE_SIGN_IN_PATH,
  isAllowedLoginRedirect,
  ACCOUNT_BASE,
} from "@/lib/redirects";
import { PageUrls } from "@/lib/pages";
import {
  buildRedirectLocation,
  findSEORedirect,
  redirectStatus,
  type SEORedirectRule,
} from "@/lib/seo-redirects";
import { isStaticPublicAssetPath } from "@/lib/wordpress-media";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
const SEO_REDIRECT_CACHE_MS = 60_000;

let redirectCache: { rules: SEORedirectRule[]; fetchedAt: number } | null = null;

type AuthUserType = "admin" | "designer" | "customer";

async function getSEORedirects(locale: string, fresh = false): Promise<SEORedirectRule[]> {
  const now = Date.now();
  if (!fresh && redirectCache && now - redirectCache.fetchedAt < SEO_REDIRECT_CACHE_MS) {
    return redirectCache.rules;
  }
  try {
    const res = await fetch(`${API_URL}/${locale}/v1/seo/redirects`, {
      headers: { Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) {
      return fresh ? [] : redirectCache?.rules ?? [];
    }
    const json = await res.json();
    const rules: SEORedirectRule[] = json?.data?.redirects ?? [];
    redirectCache = { rules, fetchedAt: now };
    return rules;
  } catch {
    return fresh ? [] : redirectCache?.rules ?? [];
  }
}

function isWebsiteDashboardRoute(path: string): boolean {
  const p = normalizePath(path);
  const base = normalizePath(PageUrls.WebsiteDashboard.Base);
  return p === base || p.startsWith(base + "/");
}

function isStudioRoute(path: string): boolean {
  const p = normalizePath(path);
  const base = normalizePath(STUDIO_BASE);
  return p === base || p.startsWith(base + "/");
}

function isAccountRoute(path: string): boolean {
  const p = normalizePath(path);
  const base = normalizePath(ACCOUNT_BASE);
  return p === base || p.startsWith(base + "/");
}

interface CustomJwtPayload extends JwtPayload {
  type?: string;
}

function getValidUserTypeFromToken(token?: string | null): AuthUserType | null {
  if (!token) return null;

  try {
    const payload = jwtDecode<CustomJwtPayload>(token);
    const nowInSeconds = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp <= nowInSeconds) {
      return null;
    }
    if (payload.type === "admin" || payload.type === "designer" || payload.type === "customer") {
      return payload.type;
    }
    return null;
  } catch {
    return null;
  }
}

function normalizePath(path: string) {
  const clean = (path || "/").split("?")[0].split("#")[0] || "/";
  const withSlash = clean.startsWith("/") ? clean : `/${clean}`;
  if (withSlash !== "/" && withSlash.endsWith("/")) return withSlash.slice(0, -1);
  return withSlash;
}

function localizePath(path: string, locale: string): string {
  const clean = normalizePath(path);
  if (locale === defaultLocale) {
    return clean === "/" ? "/" : `${clean}/`;
  }
  if (clean === "/") return `/${locale}/`;
  return `/${locale}${clean}/`;
}

function redirectToSignIn(request: NextRequest, locale: string, pathnameWithoutLocale: string, clearToken: boolean, signIn = SIGN_IN_PATH) {
  const url = request.nextUrl.clone();
  url.pathname = localizePath(signIn, locale);
  url.search = "";
  url.searchParams.set(signIn === PANEL_SIGN_IN_PATH ? "redirect" : "next", pathnameWithoutLocale + request.nextUrl.search);
  const response = NextResponse.redirect(url);
  if (clearToken) {
    response.cookies.delete("auth_token");
  }
  return response;
}

function redirectHome(request: NextRequest, locale: string) {
  const url = request.nextUrl.clone();
  url.pathname = localizePath(PageUrls.Website.Home, locale);
  url.search = "";
  return NextResponse.redirect(url);
}

function servePersianRoute(request: NextRequest, pathname: string, alreadyPrefixed: boolean) {
  const headers = new Headers(request.headers);
  headers.set('X-NEXT-INTL-LOCALE', 'fa');
  if (alreadyPrefixed) return NextResponse.next({ request: { headers } });
  const url = request.nextUrl.clone();
  url.pathname = pathname === '/' ? '/fa/' : '/fa' + pathname + '/';
  return NextResponse.rewrite(url, { request: { headers } });
}

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  if (isStaticPublicAssetPath(pathname)) {
    return NextResponse.next();
  }

  const pathnameSegments = pathname.split("/").filter(Boolean);
  const firstSegment = pathnameSegments[0];

  const hasLocale = supportedLocales.includes(firstSegment);
  const locale = hasLocale ? firstSegment : defaultLocale;

  const pathnameWithoutLocale = hasLocale ? "/" + pathnameSegments.slice(1).join("/") || "/" : pathname;

  const normalizedPath = normalizePath(pathnameWithoutLocale);
  const studioDestination = studioPath(normalizedPath);
  if (studioDestination !== normalizedPath) {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(studioDestination, locale);
    return NextResponse.redirect(url, 308);
  }
  if (normalizedPath === "/account/comments" || normalizedPath === "/account/wishlist" || normalizedPath === "/wishlist") {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(normalizedPath === "/account/comments" ? PageUrls.Website.AccountComments : PageUrls.Website.Wishlist, locale);
    return NextResponse.redirect(url, 308);
  }
  if (normalizedPath === "/search") {
    const url = request.nextUrl.clone();
    const term = url.searchParams.get("q")?.trim();
    url.pathname = localizePath(PageUrls.Website.Products, locale);
    url.search = "";
    if (term) url.searchParams.set("q", term);
    return NextResponse.redirect(url, 308);
  }
  // The old design gallery is the design list now.
  if (normalizedPath === "/designs") {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(PageUrls.Website.Products, locale);
    url.searchParams.set("type", "design");
    return NextResponse.redirect(url, 308);
  }
  // Raw models moved to the shared product address.
  const rawPath = /^\/raw-products(?:\/([^/]+))?$/.exec(normalizedPath);
  if (rawPath) {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(rawPath[1] ? `${PageUrls.Website.Products}${rawPath[1]}` : PageUrls.Website.Products, locale);
    if (!rawPath[1]) url.searchParams.set("type", "raw");
    return NextResponse.redirect(url, 308);
  }
  const adminPath = canonicalAdminPath(normalizedPath, WEBSITE_DASHBOARD_BASE, hasLocale ? firstSegment : undefined);
  if (adminPath) {
    const url = request.nextUrl.clone();
    url.pathname = adminPath;
    return NextResponse.redirect(url, 308);
  }

  const token = request.cookies.get("auth_token")?.value;
  const userTypeFromToken = getValidUserTypeFromToken(token);
  const isAuthenticated = !!userTypeFromToken;
  const hasStaleToken = !!token && !userTypeFromToken;

  const isAuthRoute = AUTH_ROUTES.some((route) => normalizedPath.startsWith(normalizePath(route)));

  if (isWebsiteDashboardRoute(normalizedPath)) {
    if (!isAuthenticated || userTypeFromToken !== "admin") {
      if (!isAuthenticated) {
        if (normalizedPath === PANEL_SIGN_IN_PATH) {
          const response = servePersianRoute(request, "/authentication/sign-in", false);
          if (hasStaleToken) response.cookies.delete("auth_token");
          return response;
        }
        return redirectToSignIn(request, "fa", pathnameWithoutLocale, hasStaleToken, PANEL_SIGN_IN_PATH);
      }
      return redirectHome(request, locale);
    }
    return servePersianRoute(request, normalizedPath, hasLocale);
  }

  const isDesignerAuth = normalizedPath === DESIGNER_SIGN_IN_PATH || normalizedPath === DESIGNER_REGISTER_PATH;
  // The admin sign-in rewrite can pass through the proxy a second time.
  if (isPanelSignInRewrite(pathname, request.headers.get("X-NEXT-INTL-LOCALE"),
    request.nextUrl.searchParams.get("redirect"), PANEL_SIGN_IN_PATH)) {
    return servePersianRoute(request, normalizedPath, true);
  }
  if (isDesignerAuth || isAuthRoute) {
    const url = request.nextUrl.clone();
    url.pathname = localizePath(MARKETPLACE_SIGN_IN_PATH, locale);
    url.search = "";
    const target = request.nextUrl.searchParams.get("redirect") ?? request.nextUrl.searchParams.get("next");
    if (target && isAllowedLoginRedirect(target, true)) {
      url.pathname = WEBSITE_DASHBOARD_BASE;
      url.searchParams.set("redirect", target);
    } else {
      if (target) url.searchParams.set("next", target);
      if (isDesignerAuth) url.searchParams.set("designer", "1");
    }
    return NextResponse.redirect(url);
  }
  if (isStudioRoute(normalizedPath)) {
    if (!isAuthenticated) return redirectToSignIn(request, locale, pathnameWithoutLocale, hasStaleToken, MARKETPLACE_SIGN_IN_PATH);
    if (userTypeFromToken === "admin") return redirectHome(request, locale);
    if (locale !== "fa") return createMiddleware(routing)(request);
    return servePersianRoute(request, normalizedPath, hasLocale);
  }

  try {
    const isBlogArticle = /^\/blog\/[^/]+$/.test(normalizedPath);
    const localizedSlug = /^\/(?:products|designers|collections|author|blog\/category)\//.test(pathnameWithoutLocale);
    // The Persian rewrite passes through the proxy again with the same path.
    // Its first pass already looked up the current redirect rules.
    const internalRewrite = hasLocale && locale === "fa" && request.headers.get("X-NEXT-INTL-LOCALE") === "fa";
    const rules = await getSEORedirects(locale, !internalRewrite && (isBlogArticle || localizedSlug));
    const sourcePath = (isBlogArticle || localizedSlug) && locale !== defaultLocale ? pathname : pathnameWithoutLocale;
    const match = findSEORedirect(sourcePath, rules, request.url);
    if (match) {
      const dest = buildRedirectLocation(match.new_url, request.url);
      if (dest) {
        return NextResponse.redirect(dest, redirectStatus(match.code));
      }
    }
  } catch {
    // ignore redirect fetch errors
  }

  if (isAccountRoute(normalizedPath)) {
    if (!isAuthenticated || userTypeFromToken === "admin") {
      if (!isAuthenticated) {
        return redirectToSignIn(request, locale, pathnameWithoutLocale, hasStaleToken, MARKETPLACE_SIGN_IN_PATH);
      }
      return redirectHome(request, locale);
    }
  }

  if (isAuthenticated && normalizedPath === MARKETPLACE_SIGN_IN_PATH) {
    const redirectParam = request.nextUrl.searchParams.get("next");
    const targetPath = isAllowedLoginRedirect(redirectParam, false)
      ? redirectParam : PageUrls.Website.Home;
    const url = request.nextUrl.clone();
    const destination = new URL(targetPath, request.url);
    url.pathname = localizePath(destination.pathname.replace(/^\/(?:fa|en)(?=\/)/, ""), locale);
    url.search = destination.search;
    url.hash = destination.hash;
    return NextResponse.redirect(url);
  }

  const productsPath = normalizePath(PageUrls.Website.Products);
  const blogPath = normalizePath(PageUrls.Website.BlogList);
  const designersPath = normalizePath(PageUrls.Website.Designers);
  const footerPaths = [PageUrls.Website.About, PageUrls.Website.Contact, PageUrls.Website.PrivacyPolicy, PageUrls.Website.Terms];
  const usesPersianRewrite = isAuthRoute || isAccountRoute(normalizedPath) || normalizedPath === MARKETPLACE_SIGN_IN_PATH
    || normalizedPath === "/" || normalizedPath === "/designer-guide" || normalizedPath === "/designer-guide/terms" || footerPaths.some(path => normalizePath(path) === normalizedPath)
    || normalizedPath === blogPath || normalizedPath.startsWith(blogPath + "/")
    || normalizedPath === productsPath || normalizedPath.startsWith(productsPath + "/")
    || normalizedPath === designersPath || normalizedPath.startsWith(designersPath + "/")
    || normalizedPath.startsWith("/designs/");
  if (locale === "fa" && usesPersianRewrite && (!hasLocale || request.headers.get("X-NEXT-INTL-LOCALE") === "fa")) {
    // Let an internal Persian rewrite resolve the route instead of canonicalizing it a second time.
    return servePersianRoute(request, normalizedPath, hasLocale);
  }

  const handleI18nRouting = createMiddleware(routing);
  return handleI18nRouting(request);
}

export const config = {
  matcher: [
    "/((?!api|_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|wp-content|images|fonts|logo\\.webp|logo-fl\\.webp|.*\\.(?:avif|bmp|gif|ico|jpeg|jpg|mp3|mp4|ogg|pdf|png|svg|ttf|wav|webm|webp|woff2?)$).*)",
  ],
};
