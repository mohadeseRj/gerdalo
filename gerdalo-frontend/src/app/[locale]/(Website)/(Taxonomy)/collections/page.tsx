import { Suspense } from "react";
import type { Metadata } from "next";
import Image from "next/image";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { getLocale, getTranslations } from "next-intl/server";
import CollectionCards, { collectionGrid } from "@/components/website/collections/CollectionCards";
import CollectionPager from "@/components/website/collections/CollectionPager";
import LinkButton from "@/components/website/collections/LinkButton";
import CatalogListingHero from "@/components/website/ds/CatalogListingHero";
import Section from "@/components/website/ds/Section";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { getCollectionList } from "@/lib/collections-server";
import { PageUrls } from "@/lib/pages";
import { fetchActivePublicLocales } from "@/lib/public-languages";
import { taxonomyPageNumber } from "@/lib/taxonomy-locale";

import artwork from "../../../../../../public/images/collections/Three art prints on glass pedestals.png";
import folders from "../../../../../../public/images/collections/Translucent folders with mountain icon.webp";
import styles from "./collections.module.css";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [locale, t, params, locales] = await Promise.all([getLocale(), getTranslations("taxonomy"), searchParams, fetchActivePublicLocales()]);
  const page = taxonomyPageNumber(params.page);
  const suffix = page > 1 ? `?page=${page}` : "";
  const address = (code: string) => getSiteOrigin() + getCanonicalPathname(code, ["collections"]) + suffix;
  return {
    title: t("collections"),
    description: t("listSubtitle"),
    alternates: { canonical: address(locale), languages: Object.fromEntries(locales.map((code) => [code, address(code)])) },
  };
}

export default async function Page({ searchParams }: Props) {
  const [locale, t, common, params] = await Promise.all([getLocale(), getTranslations("taxonomy"), getTranslations("common.products"), searchParams]);
  const page = taxonomyPageNumber(params.page);

  return (
    <Box className={styles.page} sx={{ minHeight: "min(68svh, 780px)", pb: 5 }}>
      <CatalogListingHero
        breadcrumb={t("breadcrumb")}
        home={common("home")}
        current={t("collections")}
        title={t("collections")}
        subtitle={t("listSubtitle")}
        image={artwork}
      />
      <Section>
        <Box sx={{ pt: { xs: 3, md: 3 } }}>
          <Suspense
            key={page}
            fallback={
              <Box role="status" aria-busy="true" aria-label={t("loading")} sx={collectionGrid}>
                {[1, 2, 3, 4].map((key) => (
                  <Skeleton key={key} variant="rounded" sx={{ height: { xs: 190, md: 250 } }} />
                ))}
              </Box>
            }>
            <Cards locale={locale} page={page} />
          </Suspense>
        </Box>
      </Section>
    </Box>
  );
}

async function Cards({ locale, page }: { locale: string; page: number }) {
  const t = await getTranslations("taxonomy");
  const list = await getCollectionList(locale, page).catch(() => null);
  if (!list) return <Alert severity="error">{t("error")}</Alert>;
  if (list.total === 0)
    return (
      <Stack alignItems="center" textAlign="center" sx={{ my: 8 }}>
        <Image src={folders} alt="" sizes="100px" style={{ width: "min(40vw, 130px)", height: "auto", objectFit: "contain", marginBottom: "10px" }} />
        <Typography component="h2" sx={{ opacity: 0.7, fontSize: "1rem", mb: 2.5 }}>
          {t("listEmpty")}
        </Typography>
        <LinkButton href={PageUrls.Website.Products}>{t("seeProducts")}</LinkButton>
      </Stack>
    );
  return (
    <>
      <CollectionCards collections={list.data} />
      <CollectionPager label={t("pagination")} path={PageUrls.Website.Collections} query="" page={list.current_page} pages={list.last_page} />
    </>
  );
}
