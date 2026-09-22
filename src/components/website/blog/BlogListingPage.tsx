"use client";

import React from "react";
import { Link, usePathname } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import SearchIcon from "@mui/icons-material/Search";
import { useLocale, useTranslations } from "next-intl";
import type { Blog, BlogCategory } from "@/types/blog";
import { PageUrls } from "@/lib/pages";
import { formatBlogDate, getBlogImageUrl } from "@/lib/blog-utils";
import WebsiteBreadcrumbs from "@/components/website/WebsiteBreadcrumbs";
import { BlogCard } from "./BlogCard";
import BlogCategoryPanel from "./BlogCategoryPanel";

interface BlogListingPageProps {
  posts: Blog[];
  total: number;
  categories: BlogCategory[];
  featuredPosts?: Blog[];
  activeCategory?: BlogCategory | null;
  categoryCounts?: Record<number, number>;
}

function BlogImageFallback({ small = false }: { small?: boolean }) {
  const t = useTranslations("common.website.blog");
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: "100%",
        height: "100%",
        bgcolor: "grey.100",
        color: "text.disabled",
        fontSize: small ? "0.75rem" : "0.875rem",
        fontWeight: 600,
      }}
    >
      {t("noImage")}
    </Box>
  );
}

function FeaturedLeadImage({ post }: { post: Blog }) {
  const imageUrl = getBlogImageUrl(post);

  return (
    <Link href={PageUrls.Website.BlogPost(post.slug)} style={{ textDecoration: "none", display: "block", width: "100%", height: "100%" }}>
      <Box
        sx={{
          position: "relative",
          width: "100%",
          height: "100%",
          minWidth: 0,
          overflow: "hidden",
          borderRadius: 1,
          bgcolor: "grey.100",
          "&:hover img": { transform: "scale(1.05)" },
        }}
      >
        {imageUrl ? (
          <Box
            component="img"
            src={imageUrl}
            alt={post.title}
              sx={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100% !important",
                maxWidth: "none",
                objectFit: "cover",
                display: "block",
                transition: "transform 0.3s",
              }}
          />
        ) : (
          <Box sx={{ position: "absolute", inset: 0 }}>
            <BlogImageFallback />
          </Box>
        )}
      </Box>
    </Link>
  );
}

function FeaturedLeadMeta({ post }: { post: Blog }) {
  const locale = useLocale();
  const publishedAt = formatBlogDate(post.published_at || post.last_modified, locale);

  return (
    <Box sx={{ minWidth: 0 }}>
      <Link href={PageUrls.Website.BlogPost(post.slug)} style={{ textDecoration: "none", display: "block" }}>
        <Typography
          component="h2"
          sx={{
            display: "-webkit-box",
            WebkitLineClamp: 2,
            WebkitBoxOrient: "vertical",
            overflow: "hidden",
            fontSize: "0.875rem",
            fontWeight: 500,
            lineHeight: 1.5,
            color: "text.primary",
            "&:hover": { color: "primary.main" },
          }}
        >
          {post.title}
        </Typography>
      </Link>
      {publishedAt ? (
        <Typography sx={{ mt: 1, fontSize: "0.75rem", color: "text.disabled" }}>{publishedAt}</Typography>
      ) : null}
    </Box>
  );
}

function FeaturedSideItem({ post }: { post: Blog }) {
  const locale = useLocale();
  const imageUrl = getBlogImageUrl(post);
  const publishedAt = formatBlogDate(post.published_at || post.last_modified, locale);

  return (
    <Box
      component="article"
      sx={{
        display: "grid",
        gridTemplateColumns: { xs: "11rem minmax(0,1fr)", sm: "12rem minmax(0,1fr)" },
        alignItems: "center",
        gap: 1.5,
      }}
    >
      <Link href={PageUrls.Website.BlogPost(post.slug)} style={{ textDecoration: "none", display: "block", width: "100%" }}>
        <Box
          sx={{
            position: "relative",
            width: "100%",
            pt: 0,
            aspectRatio: "16 / 9",
            overflow: "hidden",
            borderRadius: 1,
            bgcolor: "grey.100",
            flexShrink: 0,
            "&:hover img": { transform: "scale(1.05)" },
          }}
        >
          {imageUrl ? (
            <Box
              component="img"
              src={imageUrl}
              alt={post.title}
              sx={{
                position: "absolute",
                inset: 0,
                width: "100%",
                height: "100% !important",
                maxWidth: "none",
                objectFit: "cover",
                display: "block",
                transition: "transform 0.3s",
              }}
            />
          ) : (
            <Box sx={{ position: "absolute", inset: 0 }}>
              <BlogImageFallback small />
            </Box>
          )}
        </Box>
      </Link>
      <Box sx={{ display: "flex", minWidth: 0, flexDirection: "column", justifyContent: "center" }}>
        <Link href={PageUrls.Website.BlogPost(post.slug)} style={{ textDecoration: "none" }}>
          <Typography
            component="h3"
            sx={{
              display: "-webkit-box",
              WebkitLineClamp: 2,
              WebkitBoxOrient: "vertical",
              overflow: "hidden",
              fontSize: "0.875rem",
              fontWeight: 500,
              lineHeight: 1.5,
              color: "text.primary",
              "&:hover": { color: "primary.main" },
            }}
          >
            {post.title}
          </Typography>
        </Link>
        {publishedAt ? (
          <Typography sx={{ mt: 1, fontSize: "0.75rem", color: "text.disabled" }}>{publishedAt}</Typography>
        ) : null}
      </Box>
    </Box>
  );
}

export default function BlogListingPage({
  posts,
  total,
  categories,
  featuredPosts = [],
  activeCategory = null,
  categoryCounts,
}: BlogListingPageProps) {
  const t = useTranslations("common.website.blog");
  const tBlog = useTranslations("common.app.blog");
  const pathname = usePathname();
  const showFeatured = !activeCategory && featuredPosts.length > 0;
  const leadPost = showFeatured ? featuredPosts[0] : null;
  const sideFeaturedPosts = showFeatured ? featuredPosts.slice(1, 4) : [];
  const description = activeCategory?.description || t("defaultDescription");
  const postCount = total || posts.length;

  return (
    <Box
      sx={{
        display: "grid",
        gap: 3,
        gridTemplateColumns: { md: "minmax(0,1fr) 18rem" },
        alignItems: "start",
      }}
    >
      <Box sx={{ minWidth: 0 }}>
        <WebsiteBreadcrumbs
          items={
            activeCategory
              ? [
                  { label: tBlog("blog"), href: PageUrls.Website.Home },
                  { label: tBlog("category"), href: pathname?.endsWith("/") ? pathname : `${pathname ?? ""}/` },
                ]
              : [{ label: tBlog("blog"), href: PageUrls.Website.Home }]
          }
        />
        <Box sx={{ display: "flex", flexDirection: "column", gap: { xs: 4, md: 4.5 } }}>
        {activeCategory ? (
        <Box
          component="section"
          sx={{
            position: "relative",
            overflow: "hidden",
            borderRadius: { xs: 2, sm: 3 },
            px: { xs: 3, sm: 5 },
            py: { xs: 8.5, sm: 9.5, md: 10.5 },
            textAlign: "center",
            background: "linear-gradient(135deg, rgba(255,115,0,0.08) 0%, rgba(83,121,52,0.1) 100%)",
            border: "1px solid",
            borderColor: "divider",
          }}
        >
          <Typography component="h1" sx={{ fontSize: { xs: "1.25rem", sm: "1.5rem" }, fontWeight: 600 }}>
            {activeCategory.name}
          </Typography>
          <Typography sx={{ mx: "auto", mt: 1.5, maxWidth: 640, fontSize: { xs: "0.875rem", sm: "1rem" }, lineHeight: 1.5, color: "text.secondary" }}>
            {description}
          </Typography>
        </Box>
      ) : (
        <Box component="section" sx={{ pt: 1, textAlign: "center" }}>
          <Typography component="h1" sx={{ fontSize: { xs: "1.25rem", sm: "1.5rem" }, fontWeight: 600 }}>
            {t("blog")}
          </Typography>
          <Typography sx={{ mx: "auto", mt: 1.5, maxWidth: 640, fontSize: { xs: "0.875rem", sm: "1rem" }, lineHeight: 1.5, color: "text.secondary" }}>
            {description}
          </Typography>
        </Box>
      )}

      {leadPost ? (
        <Box
          component="section"
          sx={{
            display: "grid",
            gap: { xs: 0, lg: "0 2rem" },
            rowGap: { xs: 0, lg: 0 },
            pb: 3,
            borderBottom: "1px solid",
            borderColor: "divider",
            gridTemplateColumns: sideFeaturedPosts.length ? { lg: "minmax(0,1fr) minmax(0,32rem)" } : "minmax(0,1fr)",
            alignItems: "stretch",
          }}
        >
          <Box
            sx={{
              minWidth: 0,
              gridColumn: 1,
              gridRow: 1,
              aspectRatio: "16 / 9",
              minHeight: { xs: 200, sm: 240 },
            }}
          >
            <FeaturedLeadImage post={leadPost} />
          </Box>

          <Box sx={{ gridColumn: 1, gridRow: 2, minWidth: 0, pt: 1.5 }}>
            <FeaturedLeadMeta post={leadPost} />
          </Box>

          {sideFeaturedPosts.length ? (
            <Box
              sx={{
                gridColumn: { xs: 1, lg: 2 },
                gridRow: { xs: 3, lg: 1 },
                display: "flex",
                flexDirection: "column",
                justifyContent: { xs: "flex-start", lg: "space-between" },
                gap: { xs: 2, lg: 2 },
                mt: { xs: 2.5, lg: 0 },
                minWidth: 0,
                minHeight: 0,
                height: "100%",
                pl: { lg: 0.5 },
              }}
            >
              {sideFeaturedPosts.map((post) => (
                <FeaturedSideItem key={post.id} post={post} />
              ))}
            </Box>
          ) : null}
        </Box>
      ) : null}

        <Typography component="h2" sx={{ fontSize: "1.125rem", fontWeight: 600 }}>
          {t("postCount", { count: postCount })}
        </Typography>

        <Box component="main" sx={{ minWidth: 0 }}>
          {posts.length ? (
            <Box>
              {posts.map((post) => (
                <BlogCard key={post.id} blog={post} />
              ))}
            </Box>
          ) : (
            <Box sx={{ py: 8, textAlign: "center" }}>
              <SearchIcon sx={{ fontSize: 40, color: "text.disabled", mb: 1 }} />
              <Typography sx={{ fontWeight: 600, mb: 0.5 }}>{t("noPostsFound")}</Typography>
              <Typography sx={{ color: "text.secondary", fontSize: "0.875rem" }}>{t("checkBackSoon")}</Typography>
            </Box>
          )}
        </Box>
        </Box>
      </Box>

      <Box
        component="aside"
        sx={{
          display: { xs: "none", md: "flex" },
          flexDirection: "column",
          gap: 2.5,
          position: "sticky",
          top: { xs: 80, md: 92 },
          alignSelf: "start",
          maxHeight: { md: "calc(100dvh - 112px)" },
          minHeight: 0,
        }}
      >
        <Box sx={{ display: "flex", flexDirection: "column", minHeight: 0, flex: 1, maxHeight: "100%" }}>
          <BlogCategoryPanel categories={categories} activeCategory={activeCategory} categoryCounts={categoryCounts} />
        </Box>
      </Box>
    </Box>
  );
}
