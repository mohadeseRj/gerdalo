import { getLocale } from "next-intl/server";
import type { Metadata } from "next";
import { getSEOMetadata } from "@/lib/seo-metadata";
import ContactPageClient from "@/components/website/contact/ContactPageClient";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "contact");
}

export default async function ContactPage() {
  return <ContactPageClient hasNeshanKey={Boolean(process.env.NESHAN_API_KEY)} />;
}
