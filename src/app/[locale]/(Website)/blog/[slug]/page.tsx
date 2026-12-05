import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale } from "next-intl/server";
import { getSEOMetadata } from "@/lib/seo-metadata";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { getBlogImageUrl } from "@/lib/blog-utils";
import { ApiError } from "@/lib/api-client";
import { blogService } from "@/services/blogService";
import { blogFaqService } from "@/services/blogFaqService";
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

function buildFaqJsonLd(blog: Blog, faqs: BlogFaqPublic[]) {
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
  const author = blog.author
    ? {
        "@type": "Person",
        name: blog.author.name,
        url: `${origin}${getCanonicalPathname(locale, ["author", blog.author.slug])}`,
      }
    : undefined;

  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: blog.title,
    description: blog.summary || undefined,
    image: getBlogImageUrl(blog) || undefined,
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

  let faqs: BlogFaqPublic[] = [];
  try {
    faqs = await blogFaqService.listPublicForBlog(locale, blog.id);
  } catch {
    faqs = [];
  }

  let categories: BlogCategory[] = [];
  try {
    const categoriesRes = await blogService.listCategories(locale, { per_page: 100 });
    categories = categoriesRes?.data?.data ?? [];
  } catch {
    categories = [];
  }

  const related = blog.related_blogs ?? [];
  if (related.length) {
    const enrichedRelated = await Promise.all(
      related.map(async (item) => {
        if (item.photo?.url) return item;
        try {
          const relatedRes = await blogService.getBySlugOrId(locale, item.slug);
          return {
            ...item,
            photo: relatedRes.data?.photo ?? null,
          };
        } catch {
          return { ...item, photo: item.photo ?? null };
        }
      }),
    );
    blog = { ...blog, related_blogs: enrichedRelated };
  }

  const faqJsonLd = buildFaqJsonLd(blog, faqs);
  const articleJsonLd = buildArticleJsonLd(blog, locale);

  return (
    <>
      <script
        type="application/ld+json"
        // eslint-disable-next-line react/no-danger
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleJsonLd).replace(/</g, "\\u003c") }}
      />
      {faqJsonLd && (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd).replace(/</g, "\\u003c") }}
        />
      )}
      <BlogPostPageClient blog={blog} faqs={faqs} categories={categories} />
    </>
  );
}
