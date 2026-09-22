import type { TextDirection } from "@/types/seo";

export function resolveTextDirection(_value?: string | null, _locale?: string | null): TextDirection {
  return "rtl";
}

export function isRtlDirection(value?: string | null, locale?: string | null): boolean {
  return resolveTextDirection(value, locale) === "rtl";
}

export function applyDirectionToDocument(direction: TextDirection) {
  if (typeof document === "undefined") return;
  document.documentElement.setAttribute("dir", direction);
}
