"use client";

import type { ReactNode } from "react";
import { Box } from "@mui/material";
import { Link } from "@/i18n/routing";

export default function CardLink({ href, children }: { href: string; children: ReactNode }) {
  return <Box component={Link} href={href} prefetch={false}
    sx={{ display: "block", height: "100%", color: "var(--ink-900)", textDecoration: "none" }}>{children}</Box>;
}
