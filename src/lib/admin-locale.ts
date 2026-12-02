export function canonicalAdminPath(pathname: string, base: string, locale: string): string | null {
  const clean = pathname.replace(/\/$/, '');
  const adminBase = base.replace(/\/$/, '');
  return locale !== 'fa' && (clean === adminBase || clean.startsWith(adminBase + '/')) ? clean + '/' : null;
}
