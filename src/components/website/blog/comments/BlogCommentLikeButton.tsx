"use client";

import React, { useState, useCallback } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ThumbUpOutlinedIcon from "@mui/icons-material/ThumbUpOutlined";
import { useLocale } from "next-intl";
import { usePathname } from "@/lib/router";
import { Link } from "@/i18n/routing";
import { useAuth } from "@/contexts/AuthContext";
import { blogCommentService } from "@/services/blogCommentService";
import { ApiError } from "@/lib/api-client";
import { buildSignInUrl, withLocalePrefix } from "@/lib/redirects";

interface BlogCommentLikeButtonProps {
  commentId: number;
  initialLiked: boolean;
  initialCount: number;
  onUpdate?: (liked: boolean, count: number) => void;
}

export function BlogCommentLikeButton({
  commentId,
  initialLiked,
  initialCount,
  onUpdate,
}: BlogCommentLikeButtonProps) {
  const locale = useLocale();
  const pathname = usePathname();
  const { user } = useAuth();
  const [liked, setLiked] = useState(initialLiked);
  const [count, setCount] = useState(initialCount);
  const [loading, setLoading] = useState(false);

  const applyUpdate = useCallback(
    (nextLiked: boolean, nextCount: number) => {
      setLiked(nextLiked);
      setCount(nextCount);
      onUpdate?.(nextLiked, nextCount);
    },
    [onUpdate]
  );

  const handleClick = async () => {
    if (!user) return;

    setLoading(true);
    try {
      const res = liked
        ? await blogCommentService.unlike(locale, commentId)
        : await blogCommentService.like(locale, commentId);
      applyUpdate(res.data.liked_by_current_user, res.data.likes_count);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        window.location.href = withLocalePrefix(buildSignInUrl(pathname), locale);
      }
    } finally {
      setLoading(false);
    }
  };

  const content = (
    <Box
      component="span"
      sx={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        gap: 0.75,
        lineHeight: 1,
      }}>
      <ThumbUpOutlinedIcon
        sx={{
          fontSize: 18,
          width: 18,
          height: 18,
          display: "block",
          color: liked ? "primary.main" : "#545454",
          flexShrink: 0,
        }}
      />
      <Box
        component="span"
        sx={{
          fontWeight: 500,
          fontSize: 14,
          lineHeight: 1,
          display: "block",
          minWidth: "1ch",
        }}>
        {count}
      </Box>
    </Box>
  );

  const buttonSx = {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    border: "1px solid #E1DDFF",
    borderRadius: "40px",
    px: 1.75,
    py: 0.75,
    minWidth: 0,
    minHeight: 35,
    lineHeight: 1,
    color: "inherit",
    textDecoration: "none",
    "& .MuiButton-startIcon": { display: "none" },
  } as const;

  if (!user) {
    return (
      <Button component={Link} href={buildSignInUrl(pathname)} color="inherit" sx={buttonSx}>
        {content}
      </Button>
    );
  }

  return (
    <Button disabled={loading} color="inherit" onClick={handleClick} sx={buttonSx}>
      {content}
    </Button>
  );
}
