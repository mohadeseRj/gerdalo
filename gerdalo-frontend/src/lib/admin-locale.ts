export function canonicalAdminPath(pathname: string, base: string, prefix?: string): string | null {
  const clean = pathname.replace(/\/$/, '');
  const adminBase = base.replace(/\/$/, '');
  return prefix && prefix !== 'fa' && (clean === adminBase || clean.startsWith(adminBase + '/')) ? clean + '/' : null;
}

/** A second proxy pass must resolve the internal sign-in page rather than redirect to the panel again. */
export function isPanelSignInRewrite(path: string, locale: string | null, redirect: string | null, panel: string): boolean {
  return path === "/fa/authentication/sign-in/" && locale === "fa"
    && (!redirect || redirect === panel || redirect.startsWith(panel + "/"));
}
