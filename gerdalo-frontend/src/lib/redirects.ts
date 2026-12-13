import { PageUrls } from "./pages";
import { defaultLocale, locales } from "@/i18n/routing";

export const WEBSITE_DASHBOARD_BASE = PageUrls.WebsiteDashboard.Base;
export const STUDIO_BASE = PageUrls.Website.Studio;
export const ACCOUNT_BASE = PageUrls.Website.Account;

export const SIGN_IN_PATH = "/authentication/sign-in";
export const DESIGNER_SIGN_IN_PATH = "/designer/sign-in";
export const DESIGNER_REGISTER_PATH = "/designer/register";
export const MARKETPLACE_SIGN_IN_PATH = "/account-access";

export function getLocaleFromPathname(pathname: string): string {
  const first = pathname.split("/").filter(Boolean)[0];
  return locales.includes(first as (typeof locales)[number]) ? first : defaultLocale;
}

/** Prefix path for hard navigations (window.location). next-intl Link/router already add locale. */
export function withLocalePrefix(path: string, locale: string): string {
  const [pathnamePart, query = ""] = path.split("?");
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

  return query ? `${localized}?${query}` : localized;
}

export function buildSignInUrl(redirectPath?: string): string {
  if (!redirectPath) return `${SIGN_IN_PATH}/`;
  return `${SIGN_IN_PATH}/?redirect=${encodeURIComponent(redirectPath)}`;
}

export const AUTH_ROUTES = ["/authentication/sign-in"] as const;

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
  if (!path?.startsWith("/") || /^\/[\\/]/.test(path)) return false;
  const adminPath = WEBSITE_DASHBOARD_BASE.replace(/\/$/, "");
  const adminDestination = path === adminPath || path.startsWith(WEBSITE_DASHBOARD_BASE);
  return isAdmin === adminDestination;
}
