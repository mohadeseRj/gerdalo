export const DEFAULT_LOGO_SRC = "/logo.png";
export const FOOTER_LOGO_SRC = "/images/logo-fl.png";
export const DEFAULT_FAVICON_SRC = "/favicon.svg";
export const LOGO_INTRINSIC_WIDTH = 445;
export const LOGO_INTRINSIC_HEIGHT = 417;

export function resolveSiteLogoSrc(uploadedFaviconUrl?: string | null): string {
  return uploadedFaviconUrl?.trim() || DEFAULT_LOGO_SRC;
}

export function resolveFaviconSrc(uploadedFaviconUrl?: string | null): string {
  return uploadedFaviconUrl?.trim() || DEFAULT_FAVICON_SRC;
}
