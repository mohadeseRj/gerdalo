import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { HomePageClient } from "@/components/website";
import { getSEOMetadata } from "@/lib/seo-metadata";
import { getHomepage } from "@/lib/homepage-server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "homepage");
}

export default async function HomePage() {
  return <HomePageClient data={await getHomepage(await getLocale())} />;
}
