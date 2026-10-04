"use client";

import Box from "@mui/material/Box";
import { INK, WHITE } from "@/components/website/GerdaloUI";
import type { Blog, BlogCategory, BlogLatestComment } from "@/types/blog";
import HeroSection from "./sections/HeroSection";
import StudioComboSection from "./sections/StudioComboSection";
import PopularDesignsSection from "./sections/PopularDesignsSection";
import FeedSection from "./sections/FeedSection";

type HomePageClientProps = {
  blogPosts?: Blog[];
  postsPage?: number;
  postsLastPage?: number;
  categories?: BlogCategory[];
  latestComments?: BlogLatestComment[];
};

export default function HomePageClient({
  blogPosts = [],
  postsPage = 1,
  postsLastPage = 1,
  categories = [],
  latestComments = [],
}: HomePageClientProps) {
  return (
    <Box
      sx={{
        bgcolor: WHITE,
        color: INK,
        overflowX: "clip",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root, & .MuiButton-root": { fontFamily: "var(--fontFamily)" },
      }}>
      <HeroSection />
      <StudioComboSection />
      <PopularDesignsSection />
      <FeedSection
        posts={blogPosts}
        page={postsPage}
        lastPage={postsLastPage}
        categories={categories}
        latestComments={latestComments}
      />
    </Box>
  );
}
