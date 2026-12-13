import type { Metadata } from "next";
import React from "react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import { blogService } from "@/services/blogService";
import BlogListingPage from "@/components/website/blog/BlogListingPage";
import { PageUrls } from "@/lib/pages";
import { getSEOMetadata } from "@/lib/seo-metadata";

type PageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  return getSEOMetadata(locale, "blog-category", { slug });
}

export default async function CategoryPage({ params, searchParams }: PageProps) {
  const [{ slug }, query, locale, t] = await Promise.all([params, searchParams, getLocale(), getTranslations("common.website.home.blog")]);
  const value = Number(query.page);
  const page = Number.isSafeInteger(value) && value > 0 && value <= 1_000_000 ? value : 1;
  const { data: { data: categories } } = await blogService.listCategories(locale, { per_page: 100 });
  const category = categories.find(item => item.slug === slug);
  if (!category) notFound();
  const { data: { data: posts, last_page: lastPage, total } } = await blogService.list(locale, {
    per_page: 12, page, category_id: category.id,
  });
  const pageLink = (target: number) => `${PageUrls.Website.BlogCategory(category.slug)}?page=${target}`;
  return (
    <>
      <BlogListingPage posts={posts} total={total} categories={categories} activeCategory={category} categoryCounts={{ [category.id]: total }} />
      <Stack direction="row" sx={{ gap: 1, mt: 2 }}>
        {page > 1 && <Link href={pageLink(page - 1)}><Button component="span">{t("previous")}</Button></Link>}
        {page < lastPage && <Link href={pageLink(page + 1)}><Button component="span">{t("next")}</Button></Link>}
      </Stack>
    </>
  );
}
