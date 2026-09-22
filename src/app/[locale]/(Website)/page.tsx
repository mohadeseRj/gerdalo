import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { HomePageClient } from "@/components/website";
import { getSEOMetadata } from "@/lib/seo-metadata";
import { blogService } from "@/services/blogService";
import { blogCommentService } from "@/services/blogCommentService";
import type { Blog, BlogCategory, BlogLatestComment } from "@/types/blog";

const HOME_POSTS_PER_PAGE = 20;

type PageProps = {
  searchParams: Promise<{ page?: string | string[] }>;
};

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  return getSEOMetadata(locale, "homepage");
}

function parsePage(value: string | string[] | undefined): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number.parseInt(raw ?? "1", 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

export default async function HomePage({ searchParams }: PageProps) {
  const locale = await getLocale();
  const page = parsePage((await searchParams).page);
  let blogPosts: Blog[] = [];
  let postsPage = 1;
  let postsLastPage = 1;
  let categories: BlogCategory[] = [];
  let latestComments: BlogLatestComment[] = [];

  try {
    const [postsRes, categoriesRes, commentsRes] = await Promise.all([
      blogService.list(locale, { per_page: HOME_POSTS_PER_PAGE, page }),
      blogService.listCategories(locale, { per_page: 50 }),
      blogCommentService.latest(locale, 5),
    ]);
    const paginated = postsRes?.data;
    blogPosts = paginated?.data ?? [];
    postsPage = paginated?.current_page ?? page;
    postsLastPage = Math.max(1, paginated?.last_page ?? 1);
    categories = categoriesRes?.data?.data ?? [];
    latestComments = commentsRes ?? [];
  } catch {
    blogPosts = [];
    categories = [];
    latestComments = [];
  }

  return (
    <HomePageClient
      blogPosts={blogPosts}
      postsPage={postsPage}
      postsLastPage={postsLastPage}
      categories={categories}
      latestComments={latestComments}
    />
  );
}
