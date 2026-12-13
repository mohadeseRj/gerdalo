"use client";

import React, { ReactNode } from "react";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";

interface WithSidebarLayoutProps {
  /** Primary page content */
  children: ReactNode;
  /** Sidebar content (categories, TOC, related posts, etc.) */
  sidebar: ReactNode;
  /**
   * Sidebar column width in MUI grid units (1–11).
   * Main content takes the remaining width. Defaults to 4.
   */
  sidebarWidth?: number;
  /** Side the sidebar appears on. Defaults to "right". */
  sidebarPosition?: "left" | "right";
  /** Container max-width breakpoint. Defaults to "lg". */
  maxWidth?: "xs" | "sm" | "md" | "lg" | "xl";
  /** Vertical section padding. Defaults to { xs: 6, md: 10 }. */
  py?: number | { xs?: number; sm?: number; md?: number; lg?: number };
  /**
   * When true, the sidebar becomes sticky so it scrolls with the user
   * while the main content flows normally. Defaults to false.
   */
  sidebarSticky?: boolean;
  /**
   * Top offset (px) for the sticky sidebar, used to clear a fixed header.
   * Defaults to 96.
   */
  stickyTopOffset?: number | string;
}

/**
 * WithSidebarLayout — responsive two-column layout with a configurable sidebar.
 *
 * On mobile the sidebar stacks below the main content (or above when
 * sidebarPosition is "left"). On md+ screens both columns display side-by-side.
 *
 * @example
 * <WithSidebarLayout sidebar={<BlogSidebar />} sidebarSticky>
 *   <BlogPostContent />
 * </WithSidebarLayout>
 */
export default function WithSidebarLayout({
  children,
  sidebar,
  sidebarWidth = 4,
  sidebarPosition = "right",
  maxWidth = "lg",
  py = { xs: 6, md: 10 },
  sidebarSticky = false,
  stickyTopOffset = 96,
}: WithSidebarLayoutProps) {
  const mainWidth = 12 - sidebarWidth;

  const mainCol = (
    <Grid size={{ xs: 12, md: mainWidth }}>
      {children}
    </Grid>
  );

  const sidebarCol = (
    <Grid size={{ xs: 12, md: sidebarWidth }}>
      {sidebarSticky ? (
        <Box sx={{ position: "sticky", top: stickyTopOffset }}>
          {sidebar}
        </Box>
      ) : (
        sidebar
      )}
    </Grid>
  );

  return (
    <Container maxWidth={maxWidth} sx={{ py }}>
      <Grid container spacing={{ xs: 5, md: 7 }}>
        {sidebarPosition === "left" ? (
          <>
            {sidebarCol}
            {mainCol}
          </>
        ) : (
          <>
            {mainCol}
            {sidebarCol}
          </>
        )}
      </Grid>
    </Container>
  );
}
