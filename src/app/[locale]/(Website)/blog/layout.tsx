import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import BlogLayoutClient from "./BlogLayoutClient";
import { getSEOMetadata } from "@/lib/seo-metadata";
import "../../../../../styles/blog.css";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "blog-parent");
}

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return <BlogLayoutClient>{children}</BlogLayoutClient>;
}
