import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { getSEOMetadata } from "@/lib/seo-metadata";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { getBlogImageUrl } from "@/lib/blog-utils";
import { ApiError } from "@/lib/api-client";
import { serializeJsonLd } from "@/lib/json-ld";
import { blogService } from "@/services/blogService";
import type { Blog, BlogCategory, BlogFaqPublic } from "@/types/blog";
import BlogPostPageClient from "./BlogPostPageClient";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  return getSEOMetadata(locale, "blog-post", { slug });
}

function buildFaqJsonLd(faqs: BlogFaqPublic[]) {
  if (!faqs.length) return null;
  const mainEntity = faqs
    .filter((f) => f.title && f.body)
    .map((f) => ({
      "@type": "Question",
      name: f.title,
      acceptedAnswer: {
        "@type": "Answer",
        text: f.body,
      },
    }));
  if (!mainEntity.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity,
  };
}

function buildArticleJsonLd(blog: Blog, locale: string) {
  const origin = getSiteOrigin();
  const url = `${origin}${getCanonicalPathname(locale, ["blog", blog.slug])}`;
  const image = getBlogImageUrl(blog);
  const author = blog.author
    ? {
        "@type": "Person",
        name: blog.author.name,
        url: `${origin}${getCanonicalPathname(locale, ["author", blog.author.slug])}`,
      }
    : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: blog.title,
    description: blog.summary || undefined,
    image: image ? new URL(image, origin).href : undefined,
    inLanguage: locale,
    datePublished: blog.published_at || undefined,
    dateModified: blog.last_modified || undefined,
    url,
    author,
    mainEntityOfPage: url,
  };
}

export default async function BlogPostPage({ params }: PageProps) {
  const { slug } = await params;
  const locale = await getLocale();

  let blog: Blog;
  try {
    const blogRes = await blogService.getBySlugOrId(locale, slug);
    if (!blogRes?.data) {
      notFound();
    }
    blog = blogRes.data;
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) {
      notFound();
    }
    throw err;
  }

  let categories: BlogCategory[] = [];
  try {
    const categoriesRes = await blogService.listCategories(locale, { per_page: 100 });
    categories = categoriesRes?.data?.data ?? [];
  } catch {
    categories = [];
  }

  const faqs = blog.faqs ?? [];
  const faqJsonLd = buildFaqJsonLd(faqs);
  const articleJsonLd = buildArticleJsonLd(blog, locale);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(articleJsonLd) }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqJsonLd) }}
        />
      )}
      <BlogPostPageClient blog={blog} faqs={faqs} categories={categories} />
    </>
  );
}
