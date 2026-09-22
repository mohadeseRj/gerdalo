"use client";

import React, { ElementType, ReactNode } from "react";
import Box, { BoxProps } from "@mui/material/Box";

interface FullWidthLayoutProps extends Omit<BoxProps, "component"> {
  children: ReactNode;
  /** HTML element to render. Defaults to "section". */
  component?: ElementType;
}

/**
 * FullWidthLayout — edge-to-edge, full-viewport-width section wrapper.
 * Use for hero banners, stat strips, feature showcases, and any section
 * that should span 100% of the page width without Container constraints.
 *
 * Pass any MUI Box sx props to control background, padding, etc.
 *
 * @example
 * <FullWidthLayout sx={{ bgcolor: "background.paper", py: { xs: 8, md: 14 } }}>
 *   <Container maxWidth="lg">...</Container>
 * </FullWidthLayout>
 */
export default function FullWidthLayout({
  children,
  component = "section",
  sx,
  ...rest
}: FullWidthLayoutProps) {
  return (
    <Box component={component} sx={{ width: "100%", ...sx }} {...rest}>
      {children}
    </Box>
  );
}
