import { productImageUrl } from "./product-format";

export type StudioDesign = { id: string; image: string; name: string };
export type StudioProduct = StudioDesign & { x: number; y: number; size: number };
export type HomeContent = {
  hero: { slides: string[]; eyebrow: string; titleLine1: string; titleAccent: string; speechBubble: string; imageAlt: string; benefits: string[] };
  steps: string[];
  invitation: { image: string | null; title: string; description: string; cta: string };
  studio: { designs: StudioDesign[]; products: StudioProduct[] };
  featured?: FeaturedDesign[];
};
export type FooterContent = {
  description: string;
  social: Record<"instagram" | "facebook" | "linkedin" | "x" | "bale" | "eitaa" | "rubika" | "telegram", string | null>;
  badges: Record<"enamad" | "samandehi", string | null>;
};
export type DirectoryContent = {
  subtitle: string;
  invitation: { title: string; description: string; cta: string };
};
export type FeaturedDesign = {
  id: number; slug: string; title: string; image: string; style: string | null; topic: string | null;
  designer: { name: string; slug: string } | null;
  products: { slug: string; name: string; image: string | null }[];
};

const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

/** Bundled artwork stays on the storefront; uploads and gallery previews live on the API. */
export function mediaUrl(path: string | null | undefined): string {
  if (!path) return "";
  return path.startsWith("/images/") ? path : productImageUrl(path, api) ?? "";
}

export async function getSiteContent<T>(key: "home" | "footer" | "designers", locale: string): Promise<T | null> {
  try {
    const response = await fetch(`${api.replace(/\/$/, "")}/v1/site-content/${key}?locale=${locale}`, {
      cache: "no-store", headers: { Accept: "application/json" }, signal: AbortSignal.timeout(5000),
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}
