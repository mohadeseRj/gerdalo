"use client";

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
import { SectionError } from "@/components/common/SectionFeedback";
import OfflineNotice from "@/components/common/OfflineNotice";
import { useRouter } from "@/i18n/routing";

/** بخش‌هایی که ظاهر پیشین را نگه می‌دارند؛ قاب در چیدمان اثری ندارد. */
function Classic({ children }: { children: React.ReactNode }) {
  return <div data-ui="classic" style={{ display: "contents" }}>{children}</div>;
}

function Failed() {
  const t = useTranslations("common.products");
  const router = useRouter();
  return <SectionError message={t("error")} retryLabel={t("retry")} retry={() => router.refresh()} />;
}

export default function HomePageClient({ content, data, designs, preview }: {
  content: HomeContent | null;
  data: HomepageData | null;
  designs: FeaturedDesign[] | null;
  preview: boolean;
}) {
  const labels = useTranslations("common.interfaceLabels");
  return (
    <Box
      sx={{
        color: INK,
        overflowX: "clip",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root, & .MuiButton-root": { fontFamily: "var(--fontFamily)" },
      }}>
      {preview && <Alert severity="info" sx={{ position: "fixed", top: 80, insetInlineStart: 16, zIndex: "snackbar" }}>{labels("preview")}</Alert>}
      <Classic><HeroSection content={content?.hero} /></Classic>
      <StepsSection steps={content?.steps} />
      <Classic><StudioComboSection content={content?.studio} /></Classic>
      {data?.categories ? <CategorySection categories={data.categories} /> : <Failed />}
      {data?.products ? <LatestProducts products={data.products} /> : <Failed />}
      <Classic>{designs ? <PopularDesignsSection designs={designs} /> : <Failed />}</Classic>
      <DesignerInvitation content={content?.invitation} />
      <Classic>{data && (data.posts ? <LatestPosts posts={data.posts} /> : <Failed />)}</Classic>
      <OfflineNotice />
    </Box>
  );
}
