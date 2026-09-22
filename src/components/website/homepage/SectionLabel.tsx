"use client";

import React from "react";
import Typography from "@mui/material/Typography";

interface SectionLabelProps {
  children: React.ReactNode;
  color?: string;
}

export default function SectionLabel({ children, color = "primary" }: SectionLabelProps) {
  return (
    <Typography
      sx={{
        display: "inline-block",
        fontWeight: 700,
        fontSize: "0.75rem",
        textTransform: "uppercase",
        letterSpacing: "0.1em",
        color: color === "primary" ? "primary.600" : color,
        mb: 2,
      }}>
      {children}
    </Typography>
  );
}
