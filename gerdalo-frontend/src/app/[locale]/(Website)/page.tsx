import type { Metadata } from "next";
import { cookies } from "next/headers";
import { getLocale } from "next-intl/server";
import { HomePageClient } from "@/components/website";
import { getSEOMetadata } from "@/lib/seo-metadata";
import { getFeaturedDesigns, getHomeContent, getHomepage, getHomePreview } from "@/lib/homepage-server";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const locale = await getLocale();
  const metadata = await getSEOMetadata(locale, "homepage");
  return (await searchParams).preview ? { ...metadata, robots: { index: false, follow: false } } : metadata;
}

export default async function HomePage({ searchParams }: Props) {
  const locale = await getLocale();
  const token = (await searchParams).preview ? (await cookies()).get("auth_token")?.value : undefined;
  const preview = token ? await getHomePreview(locale, token) : null;
  const [content, data, designs] = await Promise.all([
    preview ?? getHomeContent(locale),
    getHomepage(locale),
    preview ? preview.featured ?? [] : getFeaturedDesigns(locale),
  ]);
  return <HomePageClient content={content} preview={!!preview} data={data} designs={designs} />;
}
