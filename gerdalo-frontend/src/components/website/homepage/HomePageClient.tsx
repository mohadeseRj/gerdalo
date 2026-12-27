"use client";

import Box from "@mui/material/Box";
import { INK } from "@/components/website/GerdaloUI";
import HeroSection from "./sections/HeroSection";
import StudioComboSection from "./sections/StudioComboSection";
import PopularDesignsSection from "./sections/PopularDesignsSection";
import CategorySection from "./sections/CategorySection";
import DesignerInvitation from "@/components/website/designers/DesignerInvitation";
import { LatestProducts, LatestPosts } from "./sections/HomeContent";
import type { HomepageData } from "@/lib/homepage-server";
import { SectionError } from "@/components/common/SectionFeedback";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";

export default function HomePageClient({ data }: { data: HomepageData | null }) {
  const t = useTranslations("common.products");
  const router = useRouter();
  return (
    <Box
      sx={{
        color: INK,
        overflowX: "clip",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root, & .MuiButton-root": { fontFamily: "var(--fontFamily)" },
      }}>
      <HeroSection />
      <StudioComboSection />
      {data ? <>
        <CategorySection categories={data.categories} />
        <LatestProducts products={data.products} />
      </> : <SectionError message={t("error")} retryLabel={t("retry")} retry={() => router.refresh()} />}
      <DesignerInvitation />
      {data && <LatestPosts posts={data.posts} />}
      <PopularDesignsSection />
    </Box>
  );
}
