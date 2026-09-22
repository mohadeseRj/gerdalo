"use client";

import Avatar from "@mui/material/Avatar";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import { useLocale } from "next-intl";
import { formatBlogDate } from "@/lib/blog-utils";
import type { BlogCommentPublic } from "@/types/blog";

interface BlogCommentUserInfoProps {
  comment: BlogCommentPublic;
}

export function BlogCommentUserInfo({ comment }: BlogCommentUserInfoProps) {
  const locale = useLocale();
  const displayName = [comment.name, comment.last_name].filter(Boolean).join(" ");

  return (
    <Box
      sx={{
        bgcolor: "grey.100",
        borderRadius: "16px",
        py: 1,
        px: 2,
        display: "flex",
        gap: 1.5,
        alignItems: "center",
      }}
    >
      <Avatar
        src={comment.avatar_url ?? undefined}
        alt={displayName}
        sx={{
          width: 48,
          height: 48,
          bgcolor: "primary.100",
          color: "primary.main",
        }}
      >
        <PersonOutlineIcon sx={{ fontSize: "1.25rem" }} />
      </Avatar>
      <Box
        sx={{
          flex: 1,
          minWidth: 0,
          display: "flex",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.25,
          justifyContent: "space-between",
        }}
      >
        <Typography sx={{ fontSize: "0.875rem", fontWeight: 500, lineHeight: 1.5 }}>
          {displayName}
        </Typography>
        <Typography sx={{ fontSize: "0.75rem", fontWeight: 500, color: "#9F9F9F" }}>
          {formatBlogDate(comment.created_at, locale)}
        </Typography>
      </Box>
    </Box>
  );
}
