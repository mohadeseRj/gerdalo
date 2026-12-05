import { Suspense } from "react";
import { Button, Skeleton, Stack } from "@mui/material";
import { getLocale, getTranslations } from "next-intl/server";
import BlogListingPage from "@/components/website/blog/BlogListingPage";
import Section from "@/components/website/ds/Section";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { getSEOMetadata } from "@/lib/seo-metadata";
import { blogService } from "@/services/blogService";

export async function generateMetadata() {
  return getSEOMetadata(await getLocale(), "blog-parent");
}

export default async function BlogPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const t = await getTranslations("common.website.blog");
  return (
    <Suspense fallback={
      <Section sx={{ py: 4 }}>
        <Stack role="status" aria-label={t("loading")} spacing={2}>
          {[1, 2, 3].map(item => <Skeleton key={item} variant="rounded" height={140} />)}
        </Stack>
      </Section>
    }>
      <BlogPageContent searchParams={searchParams} />
    </Suspense>
  );
}

async function BlogPageContent({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const [locale, params, t] = await Promise.all([getLocale(), searchParams, getTranslations("common.website.home.blog")]);
  const value = Number(params.page);
  const page = Number.isSafeInteger(value) && value > 0 && value <= 1_000_000 ? value : 1;
  const [list, categories] = await Promise.allSettled([
    blogService.list(locale, { page, per_page: 12 }),
    blogService.listCategories(locale, { per_page: 100 }),
  ]);
  if (list.status === "rejected") {
    throw list.reason;
  }
  const { data: posts, last_page: lastPage, total } = list.value.data;
  const pageLink = (target: number) => `${PageUrls.Website.BlogList}?page=${target}`;
  return (
    <Section sx={{ py: { xs: 3, md: 5 } }}>
      <BlogListingPage posts={posts} total={total} categories={categories.status === "fulfilled" ? categories.value.data.data : []} />
      <Stack direction="row" sx={{ gap: 1, mt: 2 }}>
        {page > 1 && <Link href={pageLink(page - 1)}><Button component="span">{t("previous")}</Button></Link>}
        {page < lastPage && <Link href={pageLink(page + 1)}><Button component="span">{t("next")}</Button></Link>}
      </Stack>
    </Section>
  );
}
