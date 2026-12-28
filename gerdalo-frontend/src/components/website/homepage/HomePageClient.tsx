"use client";

import { Suspense, use } from "react";
import Box from "@mui/material/Box";
import Alert from "@mui/material/Alert";
import { useTranslations } from "next-intl";
import { INK } from "@/components/website/GerdaloUI";
import HeroSection from "./sections/HeroSection";
import StepsSection from "./sections/StepsSection";
import StudioComboSection from "./sections/StudioComboSection";
import PopularDesignsSection from "./sections/PopularDesignsSection";
import CategorySection from "./sections/CategorySection";
import DesignerInvitation from "@/components/website/designers/DesignerInvitation";
import { LatestProducts, LatestPosts } from "./sections/HomeContent";
import type { HomepageData } from "@/lib/homepage-server";
import type { FeaturedDesign, HomeContent } from "@/lib/site-content";
import { SectionError, SectionLoading } from "@/components/common/SectionFeedback";
import OfflineNotice from "@/components/common/OfflineNotice";
import Section from "@/components/website/ds/Section";
import { useRouter } from "@/i18n/routing";

/** بخش‌هایی که ظاهر پیشین را نگه می‌دارند؛ قاب در چیدمان اثری ندارد. */
function Classic({ children }: { children: React.ReactNode }) {
  return <div data-ui="classic" style={{ display: "contents" }}>{children}</div>;
}

function SectionSkeleton() {
  const t = useTranslations("common.products");
  return <Section sx={{ py: { xs: 3, md: 5 } }}>
    <SectionLoading label={t("loading")} count={4}
      layout={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr 1fr", md: "repeat(4, 1fr)" } }} item={{ height: 220 }} />
  </Section>;
}

function Failed() {
  const t = useTranslations("common.products");
  const router = useRouter();
  return <SectionError message={t("error")} retryLabel={t("retry")} retry={() => router.refresh()} />;
}

function Catalog({ promise }: { promise: Promise<HomepageData | null> }) {
  const data = use(promise);
  return <>
    {data?.categories ? <CategorySection categories={data.categories} /> : <Failed />}
    {data?.products ? <LatestProducts products={data.products} /> : <Failed />}
  </>;
}

function Popular({ promise }: { promise: Promise<FeaturedDesign[] | null> }) {
  const designs = use(promise);
  return designs ? <PopularDesignsSection designs={designs} /> : <Failed />;
}

function Posts({ promise }: { promise: Promise<HomepageData | null> }) {
  const data = use(promise);
  // A whole-request failure is already reported by the catalog sections.
  if (!data) return null;
  return data.posts ? <LatestPosts posts={data.posts} /> : <Failed />;
}

export default function HomePageClient({ content, data, designs, preview }: {
  content: HomeContent | null;
  data: Promise<HomepageData | null>;
  designs: Promise<FeaturedDesign[] | null>;
  preview: boolean;
}) {
  return (
    <Box
      sx={{
        color: INK,
        overflowX: "clip",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root, & .MuiButton-root": { fontFamily: "var(--fontFamily)" },
      }}>
      {preview && <Alert severity="info" sx={{ position: "fixed", top: 80, insetInlineStart: 16, zIndex: "snackbar" }}>پیش‌نمایش پیش‌نویس</Alert>}
      <Classic><HeroSection content={content?.hero} /></Classic>
      <StepsSection steps={content?.steps} />
      <Classic><StudioComboSection content={content?.studio} /></Classic>
      <Suspense fallback={<SectionSkeleton />}><Catalog promise={data} /></Suspense>
      <Classic><Suspense fallback={<SectionSkeleton />}><Popular promise={designs} /></Suspense></Classic>
      <DesignerInvitation content={content?.invitation} />
      <Classic><Suspense fallback={<SectionSkeleton />}><Posts promise={data} /></Suspense></Classic>
      <OfflineNotice />
    </Box>
  );
}
