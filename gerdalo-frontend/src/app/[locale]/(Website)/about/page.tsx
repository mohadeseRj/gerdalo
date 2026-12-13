import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import AboutPageClient from "@/components/website/about/AboutPageClient";
import { getSEOMetadata } from "@/lib/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "about");
}

export default function AboutPage() {
  return <AboutPageClient />;
}
