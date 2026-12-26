export function safeLoginPath(path: string | null): boolean {
  if (!path || !path.startsWith("/") || /[\\\u0000-\u001f\u007f]/.test(path)) return false;
  try {
    const url = new URL(path, "https://gerdalo.invalid");
    const pathname = decodeURIComponent(url.pathname);
    return url.origin === "https://gerdalo.invalid" && !/^\/[\/\\]/.test(pathname)
      && !/[\\\u0000-\u001f\u007f]/.test(pathname)
      && !/^\/(?:fa\/|en\/)?(?:login|authentication|account-access|api|_next)(?:\/|$)/i.test(pathname);
  } catch {
    return false;
  }
}
