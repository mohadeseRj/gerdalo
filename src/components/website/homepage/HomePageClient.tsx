"use client";

import Box from "@mui/material/Box";
import { INK, WHITE } from "@/components/website/GerdaloUI";
import HeroSection from "./sections/HeroSection";
import StudioComboSection from "./sections/StudioComboSection";
import PopularDesignsSection from "./sections/PopularDesignsSection";

export default function HomePageClient() {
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
    </Box>
  );
}
