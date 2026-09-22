import { PageUrls } from "./pages";

export const WEBSITE_DASHBOARD_BASE = PageUrls.WebsiteDashboard.Base;

export const SIGN_IN_PATH = "/authentication/sign-in";

export function buildSignInUrl(redirectPath?: string): string {
  if (!redirectPath) return `${SIGN_IN_PATH}/`;
  return `${SIGN_IN_PATH}/?redirect=${encodeURIComponent(redirectPath)}`;
}

export const AUTH_ROUTES = ["/authentication/sign-in"] as const;

export function getPostLoginPath(userType: string): string {
  return userType === "website_editor" ? WEBSITE_DASHBOARD_BASE : PageUrls.Website.Home;
}
