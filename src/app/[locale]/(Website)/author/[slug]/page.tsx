import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import AuthorPageClient from "@/components/website/author/AuthorPageClient";
import { getSEOMetadata } from "@/lib/seo-metadata";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { authorService } from "@/services/authorService";
import type { Blog, BlogAuthor } from "@/types/blog";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const locale = await getLocale();
  const t = await getTranslations("common.website.author");
  const author = await authorService.getBySlug(locale, slug);
  if (!author) {
    return getSEOMetadata(locale, "author", { slug });
  }
  const title = author.meta_title || t("metaFallback", { name: author.name });
  const description = author.meta_description || author.short_bio || author.bio || undefined;
  const base = await getSEOMetadata(locale, "author", { slug });
  return {
    ...base,
    title: { absolute: title },
    description,
    openGraph: {
      ...base.openGraph,
      title,
      description,
    },
  };
}

function buildPersonJsonLd(author: BlogAuthor, locale: string) {
  const origin = getSiteOrigin();
  const url = `${origin}${getCanonicalPathname(locale, ["author", author.slug])}`;
  return {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    mainEntity: {
      "@type": "Person",
      name: author.name,
      url,
      description: author.short_bio || author.bio || undefined,
      jobTitle: author.job_title || undefined,
      image: author.photo?.url || undefined,
    },
  };
}

export default async function AuthorPage({ params }: PageProps) {
  const { slug } = await params;
  const locale = await getLocale();

  const author = await authorService.getBySlug(locale, slug);
  if (!author) notFound();

  let posts: Blog[] = [];
  try {
    const res = await authorService.listBlogsBySlug(locale, slug, { per_page: 20 });
    posts = res?.data?.data ?? [];
  } catch {
    posts = [];
  }

  const jsonLd = buildPersonJsonLd(author, locale);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <AuthorPageClient author={author} posts={posts} />
    </>
  );
}
