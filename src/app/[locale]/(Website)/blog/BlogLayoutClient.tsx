"use client";

import React from "react";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";

export default function BlogLayoutClient({ children }: { children: React.ReactNode }) {
  return (
    <Box component="main" sx={{ bgcolor: "background.default", pt: 1.5, pb: 7, overflowX: "clip", maxWidth: "100%" }}>
      <Container maxWidth="lg" sx={{ maxWidth: "100%", px: { xs: 2, sm: 3 } }}>
        {children}
      </Container>
    </Box>
  );
}
