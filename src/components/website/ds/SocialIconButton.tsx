"use client";

import React, { ReactNode } from "react";
import IconButton from "@mui/material/IconButton";
import { BORDER, INK, YELLOW } from "@/components/website/GerdaloUI";

interface SocialIconButtonProps {
  href: string;
  label: string;
  tone?: "light" | "dark";
  children: ReactNode;
}

/** Circular outlined icon link used for social channels. */
export default function SocialIconButton({ href, label, tone = "light", children }: SocialIconButtonProps) {
  const isExternal = href.startsWith("http");
  const onDark = tone === "dark";

  return (
    <IconButton
      component="a"
      href={href}
      aria-label={label}
      target={isExternal ? "_blank" : undefined}
      rel={isExternal ? "noopener noreferrer" : undefined}
      sx={{
        width: 42,
        height: 42,
        border: `1px solid ${onDark ? "rgba(248,241,226,0.22)" : BORDER}`,
        color: onDark ? "rgba(248,241,226,0.85)" : INK,
        "&:hover": {
          borderColor: YELLOW,
          color: onDark ? YELLOW : INK,
          bgcolor: "rgba(233,162,59,0.12)",
        },
        "& svg": { fontSize: 20 },
      }}>
      {children}
    </IconButton>
  );
}
