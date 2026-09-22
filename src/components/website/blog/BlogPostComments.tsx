"use client";

import React, { useState, useEffect, useCallback } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Divider from "@mui/material/Divider";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import { useLocale, useTranslations } from "next-intl";
import { blogCommentService } from "@/services/blogCommentService";
import { ApiError } from "@/lib/api-client";
import type { BlogCommentPublic } from "@/types/blog";
import { BlogCommentCard } from "./comments/BlogCommentCard";

const COMMENTS_PER_PAGE = 10;

function toCommentBody(text: string): string {
  const t = text.trim();
  if (!t) return "";
  return `<p>${t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br />")}</p>`;
}

interface BlogPostCommentsProps {
  blogId: number;
  initialCount?: number;
}

export function BlogPostComments({ blogId, initialCount }: BlogPostCommentsProps) {
  const t = useTranslations("common.website.blog.comments");
  const locale = useLocale();

  const [comments, setComments] = useState<BlogCommentPublic[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [body, setBody] = useState("");
  const [websiteUrl, setWebsiteUrl] = useState("");
  const [replyTo, setReplyTo] = useState<BlogCommentPublic | null>(null);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const fetchComments = async (pageNum: number) => {
    setLoading(true);
    setListError(null);
    try {
      const res = await blogCommentService.listForBlog(locale, blogId, {
        per_page: COMMENTS_PER_PAGE,
        page: pageNum,
      });
      setComments(res.data.data as BlogCommentPublic[]);
      setTotal(res.data.total);
      setPage(pageNum);
    } catch (err) {
      setListError(err instanceof ApiError ? err.message : t("loadError"));
      setComments([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComments(1);
  }, [locale, blogId]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleLikeUpdate = useCallback((commentId: number, liked: boolean, count: number) => {
    setComments((prev) =>
      prev.map((c) => {
        if (c.id === commentId) {
          return { ...c, liked_by_current_user: liked, likes_count: count };
        }
        if (c.replies?.some((r) => r.id === commentId)) {
          return {
            ...c,
            replies: c.replies.map((r) =>
              r.id === commentId ? { ...r, liked_by_current_user: liked, likes_count: count } : r
            ),
          };
        }
        return c;
      })
    );
  }, []);

  const handleReply = useCallback((comment: BlogCommentPublic) => {
    setReplyTo(comment);
    setSubmitSuccess(false);
    setSubmitError(null);
    document.getElementById("comment-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setFieldErrors({});
    setSubmitSuccess(false);

    if (websiteUrl.trim()) {
      setSubmitSuccess(true);
      setName("");
      setEmail("");
      setBody("");
      setReplyTo(null);
      return;
    }

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const bodyHtml = toCommentBody(body);
    const nextErrors: Record<string, string> = {};
    if (!trimmedName) nextErrors.name = t("nameRequired");
    if (trimmedEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(trimmedEmail)) {
      nextErrors.email = t("emailInvalid");
    }
    if (!bodyHtml) nextErrors.body = t("writeCommentError");
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setSubmitLoading(true);
    try {
      await blogCommentService.submit(locale, {
        blog_id: blogId,
        parent_id: replyTo?.id ?? null,
        name: trimmedName,
        ...(trimmedEmail ? { email: trimmedEmail } : {}),
        body: bodyHtml,
        website_url: "",
      });
      setSubmitSuccess(true);
      setName("");
      setEmail("");
      setBody("");
      setWebsiteUrl("");
      setReplyTo(null);
      setSubmitError(null);
      setFieldErrors({});
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.errors) {
          const map: Record<string, string> = {};
          for (const [key, messages] of Object.entries(err.errors)) {
            if (Array.isArray(messages) && messages[0]) map[key] = messages[0];
          }
          setFieldErrors(map);
        }
      } else {
        setSubmitError(t("genericError"));
      }
    } finally {
      setSubmitLoading(false);
    }
  };

  const totalPages = Math.ceil(total / COMMENTS_PER_PAGE);
  const showCount = initialCount ?? total;
  const showHeaderAndList = loading || showCount > 0 || !!listError;

  return (
    <Box sx={{ mt: 5 }}>
      {showHeaderAndList && (
        <>
          <Divider sx={{ mb: 4 }} />
          <Typography
            sx={{
              fontSize: "0.68rem",
              fontWeight: 800,
              textTransform: "uppercase",
              letterSpacing: "0.1em",
              color: "text.disabled",
              mb: 2,
            }}
          >
            {t("comments")} {showCount > 0 && `(${showCount})`}
          </Typography>

          {listError && (
            <Alert severity="info" sx={{ mb: 2, borderRadius: 2 }}>
              {listError}
            </Alert>
          )}
          {loading && page === 1 ? (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mb: 4 }}>
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} variant="rounded" height={160} sx={{ borderRadius: "30px" }} />
              ))}
            </Box>
          ) : comments.length > 0 ? (
            <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mb: 4 }}>
              {comments.map((c) => (
                <Box key={c.id}>
                  <BlogCommentCard
                    comment={c}
                    onLikeUpdate={handleLikeUpdate}
                    onReply={handleReply}
                  />
                  {c.replies && c.replies.length > 0 && (
                    <Box
                      sx={{
                        mt: 1.5,
                        ms: { xs: 1, sm: 4 },
                        display: "flex",
                        flexDirection: "column",
                        gap: 1.5,
                        borderInlineStart: "2px solid",
                        borderColor: "divider",
                        ps: { xs: 1, sm: 2 },
                        minWidth: 0,
                        maxWidth: "100%",
                      }}
                    >
                      {c.replies.map((reply) => (
                        <BlogCommentCard
                          key={reply.id}
                          comment={reply}
                          onLikeUpdate={handleLikeUpdate}
                          onReply={handleReply}
                          isReply
                        />
                      ))}
                    </Box>
                  )}
                </Box>
              ))}
              {totalPages > 1 && (
                <Box sx={{ display: "flex", gap: 1, justifyContent: "center", flexWrap: "wrap" }}>
                  <Button
                    size="small"
                    disabled={page <= 1}
                    onClick={() => fetchComments(page - 1)}
                    sx={{ textTransform: "none", fontSize: "0.8125rem" }}
                  >
                    {t("previous")}
                  </Button>
                  <Typography sx={{ alignSelf: "center", fontSize: "0.8125rem", color: "text.secondary" }}>
                    {t("pageOf", { page, totalPages })}
                  </Typography>
                  <Button
                    size="small"
                    disabled={page >= totalPages}
                    onClick={() => fetchComments(page + 1)}
                    sx={{ textTransform: "none", fontSize: "0.8125rem" }}
                  >
                    {t("next")}
                  </Button>
                </Box>
              )}
            </Box>
          ) : null}
        </>
      )}

      <Box
        sx={{
          mt: showHeaderAndList ? 0 : 5,
          pt: 4,
          borderTop: "1px solid",
          borderColor: "divider",
        }}
      >
        <Typography
          sx={{
            fontSize: "0.75rem",
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.08em",
            color: "text.secondary",
            mb: 2,
            display: "flex",
            alignItems: "center",
            gap: 1,
          }}
        >
          <ChatBubbleOutlineIcon sx={{ fontSize: "1rem" }} />
          {replyTo
            ? t("replyTo", { name: [replyTo.name, replyTo.last_name].filter(Boolean).join(" ") })
            : t("leaveComment")}
        </Typography>

        {replyTo && (
          <Alert
            severity="info"
            sx={{ mb: 2, borderRadius: 2 }}
            onClose={() => setReplyTo(null)}
          >
            {t("replyingTo", { name: [replyTo.name, replyTo.last_name].filter(Boolean).join(" ") })}
          </Alert>
        )}

        {submitSuccess && (
          <Alert severity="success" sx={{ mb: 2, borderRadius: 2 }}>
            {t("submitSuccess")}
          </Alert>
        )}
        {submitError && !fieldErrors.body && !fieldErrors.name && !fieldErrors.email && (
          <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setSubmitError(null)}>
            {submitError}
          </Alert>
        )}
        <Box
          id="comment-form"
          component="form"
          onSubmit={handleSubmit}
          sx={{
            position: "relative",
            display: "flex",
            flexDirection: "column",
            gap: 2,
            p: 2.5,
            borderRadius: "30px",
            border: "1px solid #EAEAEA",
            bgcolor: "background.paper",
            direction: "rtl",
            textAlign: "start",
            maxWidth: "100%",
            minWidth: 0,
            overflow: "hidden",
            "& .MuiInputBase-input": {
              textAlign: "start",
              direction: "rtl",
            },
            "& .MuiFormHelperText-root": {
              textAlign: "start",
            },
          }}
        >
          <Box
            aria-hidden
            sx={{
              position: "absolute",
              width: 1,
              height: 1,
              p: 0,
              m: "-1px",
              overflow: "hidden",
              clip: "rect(0, 0, 0, 0)",
              whiteSpace: "nowrap",
              border: 0,
            }}
          >
            <TextField
              tabIndex={-1}
              autoComplete="off"
              name="website_url"
              value={websiteUrl}
              onChange={(e) => setWebsiteUrl(e.target.value)}
            />
          </Box>
          <Box sx={{ display: "flex", gap: 2, flexDirection: { xs: "column", sm: "row" }, minWidth: 0 }}>
            <TextField
              placeholder={`${t("nameLabel")} *`}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              size="small"
              fullWidth
              error={!!fieldErrors.name}
              helperText={fieldErrors.name}
              inputProps={{ maxLength: 100, dir: "rtl", "aria-label": t("nameLabel") }}
              autoComplete="name"
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2 } }}
            />
            <TextField
              placeholder={t("emailLabel")}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              size="small"
              fullWidth
              error={!!fieldErrors.email}
              helperText={fieldErrors.email}
              inputProps={{ maxLength: 255, dir: "ltr", style: { textAlign: "right" }, "aria-label": t("emailLabel") }}
              autoComplete="email"
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2 } }}
            />
          </Box>
          <TextField
            placeholder={`${t("commentLabel")} *`}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
            multiline
            rows={4}
            size="small"
            fullWidth
            error={!!fieldErrors.body}
            helperText={fieldErrors.body}
            inputProps={{ maxLength: 10000, dir: "rtl", "aria-label": t("commentLabel") }}
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2 } }}
          />
          <Button
            type="submit"
            variant="contained"
            disabled={submitLoading}
            startIcon={submitLoading ? <CircularProgress size={16} color="inherit" /> : undefined}
            disableElevation
            sx={{
              textTransform: "none",
              fontWeight: 600,
              fontSize: "0.875rem",
              borderRadius: "10px",
              alignSelf: "flex-start",
              px: 3,
            }}
          >
            {submitLoading ? t("submitting") : replyTo ? t("postReply") : t("postComment")}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
