export function canonicalAdminPath(pathname: string, base: string, prefix?: string): string | null {
  const clean = pathname.replace(/\/$/, '');
  const adminBase = base.replace(/\/$/, '');
  return prefix && prefix !== 'fa' && (clean === adminBase || clean.startsWith(adminBase + '/')) ? clean + '/' : null;
}
