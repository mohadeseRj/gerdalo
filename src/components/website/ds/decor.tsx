"use client";

import React from "react";
import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";
import { INK } from "@/components/website/GerdaloUI";

interface DecorProps {
  sx?: SxProps<Theme>;
}

/** Small four-point sparkle mark. Position it with the sx prop. */
export function SparkleDecor({ sx, size = 18, color = INK }: DecorProps & { size?: number; color?: string }) {
  return (
    <Box aria-hidden sx={[{ lineHeight: 0, opacity: 0.65 }, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>}>
      <svg width={size} height={size} viewBox="0 0 20 20" fill="none">
        <path
          d="M10 1c.8 4.4 2 6.4 6.6 7.2v3.6C12 12.6 10.8 14.6 10 19c-.8-4.4-2-6.4-6.6-7.2V8.2C8 7.4 9.2 5.4 10 1z"
          stroke={color}
          strokeWidth="1.3"
          strokeLinejoin="round"
          fill="none"
        />
      </svg>
    </Box>
  );
}

/** Hand-drawn camera doodle with a dashed travel path. */
export function CameraDoodle({ sx }: DecorProps) {
  return (
    <Box
      aria-hidden
      sx={[{ opacity: 0.55, lineHeight: 0 }, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>}>
      <svg width="150" height="72" viewBox="0 0 150 72" fill="none">
        <g stroke={INK} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
          <rect x="12" y="24" width="52" height="34" rx="5" fill="none" />
          <circle cx="38" cy="41" r="10" fill="none" />
          <circle cx="38" cy="41" r="4.5" fill="none" />
          <path d="M24 24l4-6h20l4 6" fill="none" />
          <circle cx="57" cy="31" r="1.6" fill={INK} stroke="none" />
        </g>
        <path
          d="M70 50c16 8 26-24 44-14s16 22 30 18"
          stroke={INK}
          strokeWidth="1.4"
          strokeDasharray="4 5"
          strokeLinecap="round"
        />
        <path d="M140 50l6 3-4 5" stroke={INK} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </svg>
    </Box>
  );
}
