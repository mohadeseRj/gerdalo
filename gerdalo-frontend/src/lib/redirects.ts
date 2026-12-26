import { PageUrls } from "./pages";
import { safeLoginPath } from "./login-path";
import { defaultLocale, locales } from "@/i18n/routing";

export const WEBSITE_DASHBOARD_BASE = PageUrls.WebsiteDashboard.Base;
export const STUDIO_BASE = PageUrls.Website.Studio;
export const ACCOUNT_BASE = PageUrls.Website.Account;

export const SIGN_IN_PATH = "/login";
export const PANEL_SIGN_IN_PATH = "/grdl-pnl";
export const DESIGNER_SIGN_IN_PATH = "/designer/sign-in";
export const DESIGNER_REGISTER_PATH = "/designer/register";
export const MARKETPLACE_SIGN_IN_PATH = SIGN_IN_PATH;

export function getLocaleFromPathname(pathname: string): string {
  const first = pathname.split("/").filter(Boolean)[0];
  return locales.includes(first as (typeof locales)[number]) ? first : defaultLocale;
}

/** Prefix path for hard navigations (window.location). next-intl Link/router already add locale. */
export function withLocalePrefix(path: string, locale: string): string {
  const pathnamePart = path.split(/[?#]/, 1)[0];
  const query = path.slice(pathnamePart.length);
  let pathname = pathnamePart || "/";
  if (!pathname.startsWith("/")) pathname = `/${pathname}`;

  let localized: string;
  if (locale === defaultLocale) {
    localized = pathname;
  } else if (pathname === "/") {
    localized = `/${locale}/`;
  } else {
    localized = `/${locale}${pathname}`;
  }

  if (localized !== "/" && !localized.endsWith("/")) {
    localized += "/";
  }

  return localized + query;
}

export function buildSignInUrl(redirectPath?: string): string {
  if (!redirectPath) return `${SIGN_IN_PATH}/`;
  return `${SIGN_IN_PATH}/?next=${encodeURIComponent(redirectPath)}`;
}

export const AUTH_ROUTES = ["/authentication/sign-in", "/account-access"] as const;

export function getPostLoginPath(userType: string): string {
  switch (userType) {
    case "admin":
      return WEBSITE_DASHBOARD_BASE;
    case "designer":
    case "customer":
    default:
      return PageUrls.Website.Home;
  }
}

export function isAllowedLoginRedirect(path: string | null | undefined, isAdmin: boolean): path is string {
  if (!path || !safeLoginPath(path)) return false;
  const adminPath = WEBSITE_DASHBOARD_BASE.replace(/\/$/, "");
  const pathname = decodeURIComponent(new URL(path, "https://gerdalo.invalid").pathname).replace(/^\/(?:en|fa)(?=\/)/, "");
  const adminDestination = pathname === adminPath || pathname.startsWith(WEBSITE_DASHBOARD_BASE);
  return isAdmin === adminDestination;
}
