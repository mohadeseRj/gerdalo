"use client";

import React from "react";
import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";
import { GREEN, INK } from "@/components/website/GerdaloUI";

interface DecorProps {
  sx?: SxProps<Theme>;
}

/** Translucent washi-tape strip. Position it with the sx prop. */
export function TapeDecor({ sx }: DecorProps) {
  return (
    <Box
      aria-hidden
      sx={[
        {
          width: 96,
          height: 26,
          bgcolor: "rgba(226,206,158,0.85)",
          boxShadow: "0 1px 3px rgba(41,37,29,0.12)",
          transform: "rotate(-5deg)",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ] as SxProps<Theme>}
    />
  );
}

/** Faded circular postage-stamp mark. Position it with the sx prop. */
export function PostageStampDecor({ sx }: DecorProps) {
  return (
    <Box
      aria-hidden
      sx={[{ opacity: 0.3, lineHeight: 0 }, ...(Array.isArray(sx) ? sx : [sx])] as SxProps<Theme>}>
      <svg width="92" height="92" viewBox="0 0 92 92" fill="none">
        <circle cx="46" cy="46" r="43" stroke={INK} strokeWidth="1.4" />
        <circle cx="46" cy="46" r="34" stroke={INK} strokeWidth="1" strokeDasharray="3 4" />
        <path d="M20 58c10-4 18 4 26 0s16-6 26-2" stroke={INK} strokeWidth="1.2" />
        <path d="M22 64c10-4 16 4 24 0s16-6 24-2" stroke={INK} strokeWidth="1.2" />
        <path d="M30 34h32M34 40h24" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    </Box>
  );
}

/** Round rubber-stamp badge with circular caption text. */
export function RoundStampBadge({ sx, text = "MEMORIES • NOT THINGS •" }: DecorProps & { text?: string }) {
  return (
    <Box
      aria-hidden
      sx={[
        {
          width: 96,
          height: 96,
          borderRadius: "50%",
          bgcolor: "#F3EAD5",
          boxShadow: "0 6px 18px rgba(41,37,29,0.18)",
          transform: "rotate(-12deg)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ] as SxProps<Theme>}>
      <svg width="88" height="88" viewBox="0 0 88 88" fill="none">
        <circle cx="44" cy="44" r="41" stroke={GREEN} strokeWidth="1.6" />
        <circle cx="44" cy="44" r="27" stroke={GREEN} strokeWidth="1" strokeDasharray="2.5 3.5" />
        <defs>
          <path id="stamp-text-circle" d="M44 10a34 34 0 1 1 0 68 34 34 0 1 1 0-68" />
        </defs>
        <text fill={GREEN} fontSize="8.5" fontWeight="700" letterSpacing="2">
          <textPath href="#stamp-text-circle">{text}</textPath>
        </text>
        <g stroke={GREEN} strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round">
          <rect x="32" y="38" width="24" height="15" rx="2.5" fill="none" />
          <circle cx="44" cy="45.5" r="4.2" fill="none" />
          <path d="M38 38l2.4-3h7.2l2.4 3" fill="none" />
        </g>
      </svg>
    </Box>
  );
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
