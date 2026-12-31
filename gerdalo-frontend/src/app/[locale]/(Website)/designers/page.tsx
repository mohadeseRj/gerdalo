import type { Metadata } from "next";
import { Box, Typography } from "@mui/material";
import { getLocale, getTranslations } from "next-intl/server";
import Image from "next/image";
import styles from "@/components/website/designers/Directory.module.css";
import Section from "@/components/website/ds/Section";
import DesignerInvitation from "@/components/website/designers/DesignerInvitation";
import DirectoryResults from "@/components/website/designers/DirectoryResults";
import { getCanonicalPathname, getSiteOrigin } from "@/lib/canonical-path";
import { directoryQueryString, parseDirectoryQuery } from "@/lib/designer-directory-query";
import { fetchActivePublicLocales } from "@/lib/public-languages";
import { cookies } from "next/headers";
import { getDirectoryPreview } from "@/lib/homepage-server";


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
  const [locale, t, params] = await Promise.all([
    getLocale(), getTranslations("common.designerDirectory"), searchParams,
  ]);
  const query = parseDirectoryQuery(params);
  const token = params.preview ? (await cookies()).get("auth_token")?.value : undefined;
  const draft = token ? await getDirectoryPreview(locale, token) : null;
  return (
    <Box className={styles.page}>
      <Section sx={{ maxWidth: 1256 }}>
        <Box className={styles.hero}>
          <Box>
            <Typography component="h1" className={styles.title}>{t("title")}</Typography>
            <Typography className={styles.subtitle}>{draft?.subtitle || t("subtitle")}</Typography>
          </Box>
          <Image src="/images/herosection/Frosted glass icon with yellow pencil.webp"
            alt="" width={1348} height={742} priority className={styles.pencil} />
        </Box>
        <DirectoryResults locale={locale} query={query} />
        <DesignerInvitation content={draft?.invitation} hideForDesigner directory />
      </Section>
    </Box>
  );
}
