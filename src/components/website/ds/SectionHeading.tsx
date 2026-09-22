"use client";

import React, { ElementType, ReactNode } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CreateRoundedIcon from "@mui/icons-material/CreateRounded";
import { INK, sectionHeadingDotSx, YELLOW } from "@/components/website/GerdaloUI";

interface SectionHeadingProps {
  children: ReactNode;
  component?: ElementType;
  variant?: "marker" | "dot" | "plain";
  size?: "md" | "lg";
}

/** Section title with an optional amber marker icon or dot accent. */
export default function SectionHeading({
  children,
  component = "h2",
  variant = "dot",
  size = "lg",
}: SectionHeadingProps) {
  return (
    <Stack direction="row" spacing={1.2} alignItems="center">
      {variant === "marker" && (
        <CreateRoundedIcon sx={{ color: YELLOW, fontSize: size === "lg" ? 24 : 20 }} />
      )}
      {variant === "dot" && <Box sx={sectionHeadingDotSx} />}
      <Typography
        component={component}
        sx={{
          color: INK,
          fontWeight: 800,
          fontSize: size === "lg" ? { xs: 19, md: 22 } : { xs: 16, md: 17 },
          lineHeight: 1.4,
        }}>
        {children}
      </Typography>
    </Stack>
  );
}
