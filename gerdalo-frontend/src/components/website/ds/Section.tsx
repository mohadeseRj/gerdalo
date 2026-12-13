"use client";

import React, { ElementType, ReactNode } from "react";
import Container from "@mui/material/Container";
import type { SxProps, Theme } from "@mui/material/styles";
import { contentContainerSx } from "@/components/website/GerdaloUI";

interface SectionProps {
  children: ReactNode;
  component?: ElementType;
  sx?: SxProps<Theme>;
}

/** Width-constrained content section used by every block of the public site. */
export default function Section({ children, component = "section", sx }: SectionProps) {
  return (
    <Container
      component={component}
      maxWidth={false}
      sx={[contentContainerSx, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>}>
      {children}
    </Container>
  );
}
