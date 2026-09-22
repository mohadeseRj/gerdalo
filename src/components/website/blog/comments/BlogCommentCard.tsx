"use client";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import ReplyOutlinedIcon from "@mui/icons-material/ReplyOutlined";
import { useTranslations } from "next-intl";
import type { BlogCommentPublic } from "@/types/blog";
import { BlogCommentUserInfo } from "./BlogCommentUserInfo";
import { BlogCommentBody } from "./BlogCommentBody";
import { BlogCommentLikeButton } from "./BlogCommentLikeButton";

interface BlogCommentCardProps {
  comment: BlogCommentPublic;
  onLikeUpdate?: (commentId: number, liked: boolean, count: number) => void;
  onReply?: (comment: BlogCommentPublic) => void;
  isReply?: boolean;
}

export function BlogCommentCard({ comment, onLikeUpdate, onReply, isReply = false }: BlogCommentCardProps) {
  const t = useTranslations("common.website.blog.comments");

  return (
    <Box
      id={`comment-${comment.id}`}
      sx={{
        pt: isReply ? 3 : 4,
        pb: 2.5,
        px: 2.5,
        borderRadius: "30px",
        border: "1px solid #EAEAEA",
        scrollMarginTop: 24,
        bgcolor: isReply ? "rgba(41,37,29,0.02)" : "background.paper",
        maxWidth: "100%",
        minWidth: 0,
        overflow: "hidden",
      }}
    >
      <BlogCommentUserInfo comment={comment} />
      <BlogCommentBody comment={comment} />
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1.5,
          width: "100%",
          minWidth: 0,
        }}>
        {onReply ? (
          <Button
            size="small"
            color="inherit"
            onClick={() => onReply(comment)}
            startIcon={<ReplyOutlinedIcon sx={{ fontSize: 16, transform: "scaleX(-1)" }} />}
            sx={{
              textTransform: "none",
              fontWeight: 600,
              fontSize: "0.8125rem",
              color: "text.secondary",
              borderRadius: "40px",
              px: 1.5,
              flexShrink: 0,
              gap: 0.5,
              "& .MuiButton-startIcon": {
                marginInlineEnd: 0.5,
                marginInlineStart: 0,
              },
              "&:hover": { bgcolor: "action.hover", color: "text.primary" },
            }}>
            {t("reply")}
          </Button>
        ) : (
          <Box />
        )}
        <BlogCommentLikeButton
          commentId={comment.id}
          initialLiked={comment.liked_by_current_user}
          initialCount={comment.likes_count}
          onUpdate={(liked, count) => onLikeUpdate?.(comment.id, liked, count)}
        />
      </Box>
    </Box>
  );
}
