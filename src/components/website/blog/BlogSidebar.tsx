"use client";

import React, { useEffect, useState } from "react";
import { Link } from "@/i18n/routing";
import { usePathname, useRouter } from "@/lib/router";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import Skeleton from "@mui/material/Skeleton";
import SearchIcon from "@mui/icons-material/Search";
import { useLocale, useTranslations } from "next-intl";
import { blogService } from "@/services/blogService";
import { PageUrls } from "@/lib/pages";
import { formatBlogDate, getBlogImageUrl } from "@/lib/blog-utils";
import type { BlogCategory, BlogTag, BlogPhoto } from "@/types/blog";

const RECENT_COUNT = 5;
const CATEGORIES_PER_PAGE = 20;
const TAGS_PER_PAGE = 50;

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      sx={{
        fontSize: "0.65rem",
        fontWeight: 800,
        textTransform: "uppercase",
        letterSpacing: "0.1em",
        color: "text.disabled",
        mb: 1.5,
      }}>
      {children}
    </Typography>
  );
}

function SidebarCard({ children }: { children: React.ReactNode }) {
  return (
    <Box
      sx={{
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2.5,
        p: 2.5,
        overflow: "hidden",
      }}>
      {children}
    </Box>
  );
}

export default function BlogSidebar() {
  const t = useTranslations("common.website.blog.sidebar");
  const locale = useLocale();
  const pathname = usePathname();
  const router = useRouter();
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [tags, setTags] = useState<BlogTag[]>([]);
  const [recentBlogs, setRecentBlogs] = useState<
    Array<{ id: number; title: string; slug: string; published_at: string | null; last_modified: string; photo: BlogPhoto | null }>
  >([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      blogService.listCategories(locale, { per_page: CATEGORIES_PER_PAGE }),
      blogService.listTags(locale, { per_page: TAGS_PER_PAGE }),
      blogService.list(locale, { per_page: RECENT_COUNT }),
    ])
      .then(([catRes, tagRes, blogRes]) => {
        if (cancelled) return;
        setCategories(catRes?.data?.data ?? []);
        setTags(tagRes?.data?.data ?? []);
        const blogs = blogRes?.data?.data ?? [];
        setRecentBlogs(
          blogs.map((b) => ({
            id: b.id,
            title: b.title,
            slug: b.slug,
            published_at: b.published_at,
            last_modified: b.last_modified,
            photo: b.photo ?? null,
          }))
        );
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [locale]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(PageUrls.Website.Home);
  };

  const isCategoryActive = (slug: string) => {
    const clean = pathname?.replace(/^\/[a-z]{2}(?=\/)/, "") ?? "";
    if (!slug) return clean === "/" || clean === "";
    return clean.includes(`/blog/category/${slug}`);
  };

  if (loading) {
    return (
      <Box component="aside" sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
        <Skeleton variant="rounded" height={52} sx={{ borderRadius: 2.5 }} />
        <Skeleton variant="rounded" height={200} sx={{ borderRadius: 2.5 }} />
        <Skeleton variant="rounded" height={180} sx={{ borderRadius: 2.5 }} />
        <Skeleton variant="rounded" height={120} sx={{ borderRadius: 2.5 }} />
      </Box>
    );
  }

  return (
    <Box
      component="aside"
      sx={{
        display: "flex",
        flexDirection: "column",
        gap: 2.5,
        position: { lg: "sticky" },
        top: { lg: 100 },
        maxHeight: { lg: "calc(100dvh - 120px)" },
        minHeight: 0,
        overflowY: { lg: "auto" },
        overscrollBehavior: "contain",
      }}>
      {/* Search */}
      <Box component="form" onSubmit={handleSearchSubmit}>
        <TextField
          placeholder={t("searchPlaceholder")}
          size="small"
          fullWidth
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          sx={{
            "& .MuiOutlinedInput-root": {
              borderRadius: 2,
              bgcolor: "background.paper",
              fontSize: "0.875rem",
              "& fieldset": { borderColor: "divider" },
              "&:hover fieldset": { borderColor: "text.disabled" },
              "&.Mui-focused fieldset": { borderWidth: 1 },
            },
          }}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon sx={{ fontSize: "1rem", color: "text.disabled" }} />
                </InputAdornment>
              ),
            },
          }}
        />
      </Box>

      {/* Categories */}
      {categories.length > 0 && (
        <SidebarCard>
          <SectionLabel>{t("categories")}</SectionLabel>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 0.25 }}>
            <Link href={PageUrls.Website.Home} style={{ textDecoration: "none" }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  px: 1.25,
                  py: 0.875,
                  borderRadius: 1.5,
                  bgcolor: isCategoryActive("") ? "primary.50" : "transparent",
                  transition: "background 0.15s",
                  "&:hover": { bgcolor: isCategoryActive("") ? "primary.50" : "action.hover" },
                }}>
                <Typography
                  sx={{
                    fontSize: "0.8375rem",
                    fontWeight: isCategoryActive("") ? 600 : 400,
                    color: isCategoryActive("") ? "primary.main" : "text.secondary",
                    transition: "color 0.15s",
                  }}>
                  {t("allPosts")}
                </Typography>
              </Box>
            </Link>
            {categories.map((cat) => (
              <Link key={cat.id} href={PageUrls.Website.BlogCategory(cat.slug)} style={{ textDecoration: "none" }}>
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    px: 1.25,
                    py: 0.875,
                    borderRadius: 1.5,
                    bgcolor: isCategoryActive(cat.slug) ? "primary.50" : "transparent",
                    transition: "background 0.15s",
                    "&:hover": { bgcolor: isCategoryActive(cat.slug) ? "primary.50" : "action.hover" },
                  }}>
                  <Typography
                    sx={{
                      fontSize: "0.8375rem",
                      fontWeight: isCategoryActive(cat.slug) ? 600 : 400,
                      color: isCategoryActive(cat.slug) ? "primary.main" : "text.secondary",
                      transition: "color 0.15s",
                    }}>
                    {cat.name}
                  </Typography>
                  {isCategoryActive(cat.slug) && (
                    <Box sx={{ width: 5, height: 5, borderRadius: "50%", bgcolor: "primary.main", flexShrink: 0 }} />
                  )}
                </Box>
              </Link>
            ))}
          </Box>
        </SidebarCard>
      )}

      {/* Recent posts */}
      {recentBlogs.length > 0 && (
        <SidebarCard>
          <SectionLabel>{t("recentPosts")}</SectionLabel>
          <Box sx={{ display: "flex", flexDirection: "column" }}>
            {recentBlogs.map((post, idx) => {
              const imageUrl = getBlogImageUrl(post);
              return (
              <Link key={post.id} href={PageUrls.Website.BlogPost(post.slug)} style={{ textDecoration: "none" }}>
                <Box
                  sx={{
                  py: 1.25,
                  borderBottom: idx < recentBlogs.length - 1 ? "1px solid" : "none",
                  borderColor: "divider",
                  display: "flex",
                  alignItems: "center",
                  gap: 1.5,
                  "&:hover .rp-title": { color: "primary.main" },
                  }}>
                  {imageUrl && (
                    <Box
                      component="img"
                      src={imageUrl}
                      alt=""
                      sx={{
                        width: "100%",
                        minWidth: 0,
                        maxWidth: 88,
                        aspectRatio: "16 / 9",
                        height: "auto",
                        borderRadius: 1.5,
                        objectFit: "cover",
                        objectPosition: "center",
                        flexShrink: 0,
                        display: "block",
                      }}
                    />
                  )}
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      className="rp-title"
                      sx={{
                        fontSize: "0.8375rem",
                        fontWeight: 500,
                        color: "text.primary",
                        lineHeight: 1.45,
                        mb: 0.25,
                        transition: "color 0.15s",
                        display: "-webkit-box",
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: "vertical",
                        overflow: "hidden",
                      }}>
                      {post.title}
                    </Typography>
                    <Typography sx={{ fontSize: "0.7rem", color: "text.disabled" }}>
                      {formatBlogDate(post.published_at || post.last_modified, locale)}
                    </Typography>
                  </Box>
                </Box>
              </Link>
              );
            })}
          </Box>
        </SidebarCard>
      )}

      {/* Tags */}
      {tags.length > 0 && (
        <SidebarCard>
          <SectionLabel>{t("tags")}</SectionLabel>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.75 }}>
            {tags.map((tag) => (
              <Box
                key={tag.id}
                component={Link}
                href={PageUrls.Website.Home}
                sx={{
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  px: 1.25,
                  py: 0.4,
                  borderRadius: 5,
                  border: "1px solid",
                  borderColor: "divider",
                  bgcolor: "background.default",
                  fontSize: "0.75rem",
                  fontWeight: 500,
                  color: "text.secondary",
                  transition: "all 0.15s",
                  "&:hover": {
                    borderColor: "primary.main",
                    bgcolor: "primary.50",
                    color: "primary.main",
                  },
                }}>
                {tag.name}
              </Box>
            ))}
          </Box>
        </SidebarCard>
      )}
    </Box>
  );
}
