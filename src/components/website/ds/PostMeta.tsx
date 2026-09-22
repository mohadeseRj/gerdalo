"use client";

import React from "react";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import { MUTED } from "@/components/website/GerdaloUI";

interface PostMetaProps {
  date?: string;
  commentsCount?: number | null;
  locale?: string;
}

function formatCount(locale: string | undefined, value: number): string {
  try {
    return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : locale).format(value);
  } catch {
    return String(value);
  }
}

/** Date and comment-count meta row shown under post titles. */
export default function PostMeta({ date, commentsCount, locale }: PostMetaProps) {
  return (
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ color: MUTED, width: "100%" }}>
      {date && <Typography sx={{ fontSize: 12 }}>{date}</Typography>}
      <Stack direction="row" alignItems="center" sx={{ gap: 0.5 }}>
        <ChatBubbleOutlineIcon sx={{ fontSize: 14, flexShrink: 0 }} />
        <Typography sx={{ fontSize: 12, lineHeight: 1 }}>{formatCount(locale, commentsCount ?? 0)}</Typography>
      </Stack>
    </Stack>
  );
}
