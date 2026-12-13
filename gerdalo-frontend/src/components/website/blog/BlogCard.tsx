"use client";

import React from "react";
import { Link } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Skeleton from "@mui/material/Skeleton";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import type { Blog } from "@/types/blog";
import { PageUrls } from "@/lib/pages";
import { formatBlogDate, getBlogExcerpt, getBlogImageUrl } from "@/lib/blog-utils";
import { INK, ORANGE } from "@/components/website/GerdaloUI";
import { useLocale } from "next-intl";
import { BlogPostThumbnail } from "./BlogPostThumbnail";

interface BlogCardProps {
  blog: Blog;
}

function CategoryBadge({ label, href }: { label: string; href: string }) {
  return (
    <Link href={href} style={{ textDecoration: "none", flexShrink: 0 }}>
      <Box
        component="span"
        sx={{
          display: "inline-block",
          px: 1.25,
          py: 1,
          borderRadius: "20px",
          bgcolor: "rgba(255,115,0,0.08)",
          color: ORANGE,
          fontSize: { xs: 11, md: 12 },
          lineHeight: "16px",
          fontWeight: 500,
          whiteSpace: "nowrap",
          transition: "background-color 0.2s",
          "&:hover": { bgcolor: "rgba(255,115,0,0.14)" },
        }}>
        {label}
      </Box>
    </Link>
  );
}

export function BlogCard({ blog }: BlogCardProps) {
  const locale = useLocale();
  const imageUrl = getBlogImageUrl(blog);
  const publishedAt = formatBlogDate(blog.published_at || blog.last_modified, locale);
  const excerpt = getBlogExcerpt(blog, 180);
  const commentCount = blog.approved_comments_count ?? 0;

  return (
    <Box
      component="article"
      sx={{
        position: "relative",
        mb: 2,
        display: "flex",
        width: "100%",
        minWidth: 0,
        flexDirection: { xs: "column", md: "row" },
        alignItems: { xs: "stretch", md: "flex-start" },
        gap: { xs: 1, md: 2 },
        borderRadius: "25px",
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.paper",
        px: { xs: 2, md: 2.5 },
        py: { xs: 1.5, md: 2 },
      }}>
      <Box
        component={Link}
        href={PageUrls.Website.BlogPost(blog.slug)}
        sx={{
          display: "block",
          flex: "0 0 auto",
          alignSelf: { xs: "stretch", md: "flex-start" },
          width: { xs: "100%", md: 270 },
          maxWidth: "100%",
          mt: { xs: 2.5, md: 0 },
          lineHeight: 0,
          textDecoration: "none",
        }}>
        <BlogPostThumbnail title={blog.title} imageUrl={imageUrl} radius="10px" />
      </Box>

      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
        {blog.category ? (
          <Box sx={{ width: "100%", overflowX: "auto", my: { xs: 1, md: 0 } }}>
            <Box sx={{ display: "flex", alignItems: "center", gap: 1, width: "max-content" }}>
              <CategoryBadge label={blog.category.name} href={PageUrls.Website.BlogCategory(blog.category.slug)} />
            </Box>
          </Box>
        ) : null}

        <Link href={PageUrls.Website.BlogPost(blog.slug)} style={{ textDecoration: "none" }}>
          <Typography
            component="h2"
            sx={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              fontSize: { xs: 14, md: 16 },
              fontWeight: 500,
              lineHeight: 1.75,
              color: INK,
              transition: "color 0.2s",
              "&:hover": { color: ORANGE },
            }}>
            {blog.title}
          </Typography>
        </Link>

        {excerpt ? (
          <Typography
            sx={{
              display: "-webkit-box",
              WebkitLineClamp: { xs: 1, xl: 2 },
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              fontSize: { xs: 12, md: 14 },
              fontWeight: 500,
              lineHeight: 1.75,
              color: "#545454",
            }}>
            {excerpt}
          </Typography>
        ) : null}

        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mt: 0.5 }}>
          {publishedAt ? (
            <Typography component="time" sx={{ fontSize: { xs: 12, md: 14 }, lineHeight: 1.75, color: "#9F9F9F" }}>
              {publishedAt}
            </Typography>
          ) : (
            <span />
          )}
          {commentCount > 0 ? (
            <Box component="span" sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
              <Typography component="span" sx={{ color: ORANGE, fontWeight: 500, fontSize: { xs: 12, md: 14 } }}>
                {commentCount > 99 ? "+99" : commentCount}
              </Typography>
              <ChatBubbleOutlineIcon sx={{ fontSize: 20, color: ORANGE }} />
            </Box>
          ) : null}
        </Box>
      </Box>
    </Box>
  );
}

export function BlogCardSkeleton() {
  return (
    <Box
      sx={{
        mb: 2,
        display: "flex",
        flexDirection: { xs: "column", md: "row" },
        alignItems: { xs: "stretch", md: "flex-start" },
        gap: { xs: 1, md: 2 },
        borderRadius: "25px",
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.paper",
        px: { xs: 2, md: 2.5 },
        py: { xs: 1.5, md: 2 },
      }}>
      <Skeleton
        variant="rounded"
        sx={{ width: { xs: "100%", md: 270 }, maxWidth: "100%", aspectRatio: "16 / 9", height: "auto", mx: { xs: "auto", md: 0 }, borderRadius: "10px" }}
      />
      <Box sx={{ flex: 1, width: "100%" }}>
        <Skeleton variant="rounded" width={112} height={32} sx={{ mb: 1, borderRadius: "20px" }} />
        <Skeleton width="80%" height={24} sx={{ mb: 1 }} />
        <Skeleton width="100%" height={20} />
        <Box sx={{ display: "flex", justifyContent: "space-between", mt: 1 }}>
          <Skeleton width={96} height={18} />
          <Skeleton width={48} height={18} />
        </Box>
      </Box>
    </Box>
  );
}
