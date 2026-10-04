import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { HomePageClient } from "@/components/website";
import { getSEOMetadata } from "@/lib/seo-metadata";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "homepage");
}

export default function HomePage() {
  return <HomePageClient />;
}
