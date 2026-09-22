"use client";

import React, { ElementType, ReactNode } from "react";
import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";
import { cardRadius, CREAM } from "@/components/website/GerdaloUI";

interface SurfaceCardProps {
  children: ReactNode;
  component?: ElementType;
  sx?: SxProps<Theme>;
}

/** Warm cream card surface used for intro, sidebar widgets and callouts. */
export default function SurfaceCard({ children, component = "div", sx }: SurfaceCardProps) {
  return (
    <Box
      component={component}
      sx={[
        { bgcolor: CREAM, borderRadius: cardRadius, p: { xs: 2.5, md: 3 } },
        ...(Array.isArray(sx) ? sx : [sx]),
      ] as SxProps<Theme>}>
      {children}
    </Box>
  );
}
