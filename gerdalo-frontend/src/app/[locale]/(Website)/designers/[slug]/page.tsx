import { cache, Suspense } from "react";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { Box, Paper, Stack, Typography } from "@mui/material";
import DesignerCollections from "@/components/website/designers/DesignerCollections";
import DesignerHeader from "@/components/website/designers/DesignerHeader";
import DesignerPageSkeleton from "@/components/website/designers/DesignerPageSkeleton";
import DesignerTabs from "@/components/website/designers/DesignerTabs";
import DesignerWorks from "@/components/website/designers/DesignerWorks";
import ReportPageLink from "@/components/website/designers/ReportPageLink";
import Section from "@/components/website/ds/Section";
import { ApiError } from "@/lib/api-client";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { designerQueryString, openTab, parseDesignerQuery } from "@/lib/designer-directory-query";
import { productImageUrl } from "@/lib/product-format";
import { getDesignerWorks, getPublicDesigner } from "@/services/designerDirectoryService";

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const load = cache(async (locale: string, slug: string, tag: string) => {
  try {
    return await getPublicDesigner(locale, slug, tag);
  } catch (error) {
    if (error instanceof ApiError && [404, 422].includes(error.status)) notFound();
    throw error;
  }
});

/** A Persian address may arrive still encoded. */
function decode(slug: string) {
  try { return decodeURIComponent(slug); } catch { return slug; }
}

async function read({ params, searchParams }: Props) {
  const [locale, { slug }, search] = await Promise.all([getLocale(), params, searchParams]);
  const query = parseDesignerQuery(search);
  const page = await load(locale, decode(slug), query.tag);
  if ("redirect" in page) {
    permanentRedirect(getCanonicalPathname(locale, ["designers", encodeURIComponent(page.redirect)]) + designerQueryString(query));
  }
  return { locale, query, page };
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const [{ locale, query, page }, t] = await Promise.all([read(props), getTranslations("common.publicDesigner")]);
  const { profile, seo, locales } = page;
  const origin = getSiteOrigin();
  const path = (code: string, slug: string) => origin + getCanonicalPathname(code, ["designers", slug]);
  const description = seo.description || t("seoDescription", { name: profile.name });
  const image = productImageUrl(seo.image, process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api");
  // Tag, filter and sort addresses, and a page without published work, are not indexed (F-442).
  const indexable = seo.indexable && !query.tag && !query.category && query.sort === "newest";
  const view = designerQueryString({ ...query, tag: "", category: "", sort: "newest" });
  return {
    title: seo.title,
    description,
    ...(!indexable && { robots: { index: false, follow: true } }),
    openGraph: { title: seo.title, description, ...(image && { images: [image] }) },
    alternates: {
      canonical: path(locale, profile.slug) + view,
      languages: Object.fromEntries(Object.entries(locales).map(([code, slug]) => [code, path(code, slug)])),
    },
    other: { "designer-profile-slugs": JSON.stringify(locales) },
  };
}

/** A missing or moved page is settled before anything is sent, so it keeps its 404 or redirect status. */
export default async function Page(props: Props) {
  const data = await read(props);
  return <Suspense fallback={<DesignerPageSkeleton />}><DesignerPage {...data} /></Suspense>;
}

async function DesignerPage({ locale, query, page }: Awaited<ReturnType<typeof read>>) {
  const t = await getTranslations("common.publicDesigner");
  const { profile, totals, counts, tag, collections } = page;
  const tab = openTab(query.tab, counts);
  const works = tab === "products" || tab === "designs"
    ? await getDesignerWorks(locale, profile.slug, tab, query).catch(() => null) : null;

  return (
    <Section>
      <Stack spacing={{ xs: 2, md: 3 }} sx={{ py: { xs: 2, md: 5 } }}>
        <DesignerHeader profile={profile} totals={totals} />
        <DesignerTabs slug={profile.slug} query={query} active={tab} counts={counts} tag={tag} />
        <Box id="designer-works" role={tab ? "tabpanel" : undefined} aria-labelledby={tab ? `designer-tab-${tab}` : undefined}>
          {tab === "collections" ? <DesignerCollections collections={collections} />
            : tab ? <DesignerWorks key={designerQueryString({ ...query, tab })} slug={profile.slug} tab={tab} query={query} initial={works} />
              : <Paper variant="outlined" sx={{ p: 5, textAlign: "center", borderRadius: "var(--radius-lg)" }}>
                <Typography>{t("comingSoon")}</Typography>
              </Paper>}
        </Box>
        <ReportPageLink slug={profile.slug} label={t("report")} />
      </Stack>
    </Section>
  );
}
