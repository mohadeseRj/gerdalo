import type { Metadata } from "next";
import React from "react";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Button from "@mui/material/Button";
import { blogService } from "@/services/blogService";
import { ApiError } from "@/lib/api-client";
import BlogListingPage from "@/components/website/blog/BlogListingPage";
import { PageUrls } from "@/lib/pages";
import { getSEOMetadata } from "@/lib/seo-metadata";
import type { Blog, BlogCategory } from "@/types/blog";

const PER_PAGE = 50;

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  return getSEOMetadata(locale, "blog-category", { slug });
}

export default async function CategoryPage({ params }: PageProps) {
  const { slug } = await params;
  const locale = await getLocale();
  const t = await getTranslations("common.app.blog");

  let category: BlogCategory | null = null;
  let posts: Blog[] = [];
  let categories: BlogCategory[] = [];

  try {
    const catRes = await blogService.listCategories(locale, { per_page: 100 });
    categories = catRes?.data?.data ?? [];
    const found = categories.find((c) => c.slug === slug);
    if (found) {
      category = found;
      const blogRes = await blogService.list(locale, {
        per_page: PER_PAGE,
        category_id: found.id,
      });
      posts = blogRes?.data?.data ?? [];
    }
  } catch (err) {
    const message = err instanceof ApiError ? err.message : t("loadCategoryError");
    return (
      <Box sx={{ py: 10, textAlign: "center" }}>
        <Typography sx={{ color: "text.secondary", mb: 3, fontWeight: 500 }}>
          {message}
        </Typography>
        <Link href={PageUrls.Website.BlogList} style={{ textDecoration: "none" }}>
          <Button component="span" variant="contained" disableElevation sx={{ textTransform: "none", borderRadius: 2 }}>
            {t("allPosts")}
          </Button>
        </Link>
      </Box>
    );
  }

  if (!category) {
    notFound();
  }

  const categoryCounts: Record<number, number> = {
    [category.id]: posts.length,
  };

  return (
    <BlogListingPage
      posts={posts}
      total={posts.length}
      categories={categories}
      activeCategory={category}
      categoryCounts={categoryCounts}
    />
  );
}
