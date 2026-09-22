"use client";

import React, { useState, useRef, useEffect } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import { useTranslations } from "next-intl";
import type { BlogCommentPublic } from "@/types/blog";

interface BlogCommentBodyProps {
  comment: BlogCommentPublic;
}

const COLLAPSED_LINES = 5;

export function BlogCommentBody({ comment }: BlogCommentBodyProps) {
  const t = useTranslations("common.website.blog.comments");
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);
  const bodyRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = bodyRef.current;
    if (!el) return;
    setOverflows(el.scrollHeight > el.clientHeight + 2);
  }, [comment.body]);

  return (
    <Box sx={{ my: 3 }}>
      <Box
        ref={bodyRef}
        className="blog-body post"
        sx={{
          overflow: "hidden",
          display: "-webkit-box",
          WebkitBoxOrient: "vertical",
          ...(!expanded && overflows ? { WebkitLineClamp: COLLAPSED_LINES } : {}),
          "& p": {
            mb: 0.5,
            fontSize: "0.875rem",
            color: "text.secondary",
            lineHeight: 1.7,
          },
          "& p:last-child": { mb: 0 },
        }}
        dangerouslySetInnerHTML={{ __html: comment.body || "" }}
      />
      {overflows && (
        <Button
          onClick={() => setExpanded((v) => !v)}
          size="small"
          sx={{
            mt: 1,
            p: 0,
            minWidth: 0,
            textTransform: "none",
            fontSize: "0.8125rem",
            fontWeight: 600,
            color: "primary.main",
          }}
        >
          {expanded ? t("showLess") : t("showMore")}
        </Button>
      )}
    </Box>
  );
}
