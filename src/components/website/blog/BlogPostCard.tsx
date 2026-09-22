"use client";

import React from "react";
import { Link } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { useLocale, useTranslations } from "next-intl";
import type { Blog } from "@/types/blog";
import { PageUrls } from "@/lib/pages";
import { useRouter } from "@/lib/router";
import { getCategoryColor, formatBlogDate, estimateReadTime, getBlogExcerpt, getBlogImageUrl } from "@/lib/blog-utils";

export type BlogPostCardVariant = "card" | "featured";

interface BlogPostCardProps {
  blog: Blog;
  variant?: BlogPostCardVariant;
  /** When true, uses same card layout as default with a bit more color (e.g. for Editor's picks) */
  featured?: boolean;
}

/** Category pill — uses router.push to avoid nested anchors inside Link */
function CategoryPill({ label, href, color }: { label: string; href: string; color: string }) {
  const router = useRouter();
  return (
    <Box
      component="span"
      role="button"
      tabIndex={0}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        router.push(href);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          e.stopPropagation();
          router.push(href);
        }
      }}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        px: 1.25,
        py: 0.35,
        borderRadius: 5,
        bgcolor: color + "18",
        color,
        fontSize: "0.68rem",
        fontWeight: 700,
        letterSpacing: "0.04em",
        textTransform: "uppercase",
        cursor: "pointer",
        flexShrink: 0,
        transition: "opacity 0.15s",
        "&:hover": { opacity: 0.8 },
      }}>
      {label}
    </Box>
  );
}

/**
 * Reusable blog post card — use on blog index, category pages, and anywhere post listings are needed.
 * Supports default card variant and optional "featured" styling.
 */
export function BlogPostCard({ blog, variant = "card", featured: isFeatured = false }: BlogPostCardProps) {
  const t = useTranslations("common.website.blog");
  const locale = useLocale();
  const color = getCategoryColor();
  const dateStr = formatBlogDate(blog.published_at || blog.last_modified, locale);
  const readTime = estimateReadTime(blog.body);
  const excerpt = getBlogExcerpt(blog, variant === "featured" ? 120 : 160);
  const href = PageUrls.Website.BlogPost(blog.slug);
  const categoryHref = PageUrls.Website.BlogCategory(blog.category.slug);
  const imageUrl = getBlogImageUrl(blog);

  if (variant === "featured") {
    return (
      <Link href={href} style={{ textDecoration: "none", display: "block" }}>
        <Box
          sx={{
            display: "flex",
            gap: 2,
            p: 2,
            borderRadius: 2,
            transition: "background 0.2s",
            "&:hover": {
              bgcolor: "background.default",
              "& .feat-title": { color: "primary.main" },
            },
          }}>
          {/* Left color accent */}
          <Box
            sx={{
              width: 3,
              flexShrink: 0,
              borderRadius: 2,
              bgcolor: color,
              opacity: 0.5,
              alignSelf: "stretch",
              minHeight: 48,
            }}
          />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 0.75, flexWrap: "wrap" }}>
              <CategoryPill label={blog.category.name} href={categoryHref} color={color} />
              <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>
                {readTime}
              </Typography>
            </Box>
            <Typography
              className="feat-title"
              sx={{
                fontWeight: 700,
                color: "text.primary",
                lineHeight: 1.35,
                fontSize: "0.9375rem",
                mb: 0.5,
                transition: "color 0.2s",
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}>
              {blog.title}
            </Typography>
            <Typography
              sx={{
                color: "text.secondary",
                fontSize: "0.8rem",
                lineHeight: 1.55,
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                overflow: "hidden",
              }}>
              {excerpt}
            </Typography>
          </Box>
        </Box>
      </Link>
    );
  }

  // Default card variant (same layout for featured, with extra color accent)
  return (
    <Link href={href} style={{ textDecoration: "none", display: "block", height: "100%" }}>
      <Box
        sx={{
          display: "flex",
          flexDirection: "column",
          height: "100%",
          borderRadius: 2.5,
          border: "1px solid",
          borderColor: isFeatured ? color + "50" : "divider",
          bgcolor: isFeatured ? color + "06" : "background.paper",
          overflow: "hidden",
          transition: "box-shadow 0.25s, transform 0.25s, border-color 0.25s",
          ...(isFeatured && {
            borderTopWidth: 3,
            borderTopStyle: "solid",
            borderTopColor: color,
          }),
          "&:hover": {
            boxShadow: "0 8px 32px -8px rgba(0,0,0,0.12)",
            transform: "translateY(-2px)",
            borderColor: color + "50",
            "& .card-title": { color: "primary.main" },
          },
        }}>
        {/* Image / placeholder — fixed height so card stays compact */}
        {imageUrl ? (
          <Box
            sx={{
              position: "relative",
              width: "100%",
              minWidth: 0,
              maxWidth: "100%",
              aspectRatio: "16 / 9",
              flexShrink: 0,
              overflow: "hidden",
              display: "block",
            }}>
            <Box
              component="img"
              src={imageUrl}
              alt=""
              sx={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: "100%",
                objectFit: "cover",
                objectPosition: "center",
                display: "block",
              }}
            />
          </Box>
        ) : (
          <Box
            sx={{
              aspectRatio: "16 / 9",
              width: "100%",
              minWidth: 0,
              flexShrink: 0,
              background: `linear-gradient(135deg, ${color}12 0%, ${color}06 100%)`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              position: "relative",
              overflow: "hidden",
            }}>
            <Box
              sx={{
                position: "absolute",
                width: 120,
                height: 120,
                borderRadius: "50%",
                background: color + "10",
                top: -30,
                right: -20,
              }}
            />
            <ArticleOutlinedIcon sx={{ fontSize: "2.25rem", color, opacity: 0.18, position: "relative", zIndex: 1 }} />
          </Box>
        )}

        {/* Card body */}
        <Box sx={{ p: 2.5, display: "flex", flexDirection: "column", flex: 1 }}>
          {/* Category + read time */}
          <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.25, flexWrap: "wrap" }}>
            <CategoryPill label={blog.category.name} href={categoryHref} color={color} />
            <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>
              {readTime}
            </Typography>
          </Box>

          {/* Title */}
          <Typography
            className="card-title"
            sx={{
              fontWeight: 700,
              color: "text.primary",
              fontSize: "0.9375rem",
              lineHeight: 1.4,
              mb: 1,
              transition: "color 0.2s",
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
            }}>
            {blog.title}
          </Typography>

          {/* Excerpt */}
          <Typography
            sx={{
              color: "text.secondary",
              fontSize: "0.8125rem",
              lineHeight: 1.65,
              display: "-webkit-box",
              WebkitLineClamp: 3,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              flex: 1,
              mb: 2,
            }}>
            {excerpt}
          </Typography>

          {/* Footer */}
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              pt: 1.5,
              borderTop: "1px solid",
              borderColor: "divider",
              mt: "auto",
            }}>
            <Typography sx={{ fontSize: "0.75rem", color: "text.disabled", display: "flex", alignItems: "center", gap: 0.5 }}>
              <CalendarTodayOutlinedIcon sx={{ fontSize: "0.8rem" }} />
              {dateStr}
            </Typography>
            <Box
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.5,
                color: "primary.main",
                fontSize: "0.75rem",
                fontWeight: 600,
              }}>
              {t("read")}
              <ArrowForwardIcon
                sx={{ fontSize: "0.85rem", transform: (theme) => (theme.direction === "rtl" ? "scaleX(-1)" : "none") }}
              />
            </Box>
          </Box>
        </Box>
      </Box>
    </Link>
  );
}
