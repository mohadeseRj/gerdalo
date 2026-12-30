import { Suspense } from "react";
import type { Metadata } from "next";
import { Box } from "@mui/material";
import { getLocale, getTranslations } from "next-intl/server";
import CatalogListingHero from "@/components/website/ds/CatalogListingHero";
import Section from "@/components/website/ds/Section";
import DesignerInvitation from "@/components/website/designers/DesignerInvitation";
import DirectoryResults, { DirectoryCount, DirectoryFilters, DirectoryLoading } from "@/components/website/designers/DirectoryResults";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { directoryQueryString, parseDirectoryQuery } from "@/lib/designer-directory-query";
import { fetchActivePublicLocales } from "@/lib/public-languages";
import { cookies } from "next/headers";
import { getDirectoryPreview } from "@/lib/homepage-server";
import { getSiteContent, type DirectoryContent } from "@/lib/site-content";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [locale, t, params, activeLocales] = await Promise.all([
    getLocale(), getTranslations("common.designerDirectory"), searchParams, fetchActivePublicLocales(),
  ]);
  const query = parseDirectoryQuery(params);
  const queryString = directoryQueryString(query);
  const origin = getSiteOrigin();
  // Search, filter and sort addresses stay out of search engines (F-442).
  const filtered = query.q !== "" || query.sort !== "newest" || query.specialty.length > 0;
  return {
    title: t("title"),
    description: t("subtitle"),
    ...(filtered && { robots: { index: false, follow: true } }),
    alternates: {
      canonical: origin + getCanonicalPathname(locale, ["designers"]) + queryString,
      languages: Object.fromEntries(activeLocales.map(code => [code,
        origin + getCanonicalPathname(code, ["designers"]) + queryString,
      ])),
    },
  };
}

export default async function Page({ searchParams }: Props) {
  const [locale, t, common, params] = await Promise.all([
    getLocale(), getTranslations("common.designerDirectory"), getTranslations("common.products"), searchParams,
  ]);
  const query = parseDirectoryQuery(params);
  const token = params.preview ? (await cookies()).get("auth_token")?.value : undefined;
  const draft = token ? await getDirectoryPreview(locale, token) : null;
  const content = draft ?? await getSiteContent<DirectoryContent>("designers", locale);

  return (
    <Box sx={{ bgcolor: "var(--paper-0)", pb: 3 }}>
      <CatalogListingHero breadcrumb={common("breadcrumb")} home={common("home")} current={t("title")}
        title={t("title")} subtitle={content?.subtitle || t("subtitle")}
        meta={<Suspense><DirectoryCount locale={locale} query={query} /></Suspense>} />
      <Section>
        <Suspense fallback={null}>
          <DirectoryFilters locale={locale} query={query} />
        </Suspense>
        <Suspense key={directoryQueryString(query)} fallback={<DirectoryLoading label={t("loading")} />}>
          <DirectoryResults locale={locale} query={query} />
        </Suspense>
      </Section>
      <DesignerInvitation content={content?.invitation} hideForDesigner />
    </Box>
  );
}
