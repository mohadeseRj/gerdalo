import type { TextDirection } from "@/types/seo";

export function resolveTextDirection(value?: string | null, locale?: string | null): TextDirection {
  if (locale === "en") return "ltr";
  if (locale === "fa") return "rtl";
  if (value === "ltr" || value === "rtl") return value;
  return "rtl";
}

export function isRtlDirection(value?: string | null, locale?: string | null): boolean {
  return resolveTextDirection(value, locale) === "rtl";
}

export function applyDirectionToDocument(direction: TextDirection) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("dir", direction);
}
