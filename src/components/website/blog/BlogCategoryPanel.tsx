"use client";

import React from "react";
import { Link } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import { useTranslations } from "next-intl";
import type { BlogCategory, BlogCategoryRef } from "@/types/blog";
import { PageUrls } from "@/lib/pages";
import { TEAL } from "@/components/website/GerdaloUI";
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined";

interface BlogCategoryPanelProps {
  categories: BlogCategory[];
  activeCategory?: BlogCategoryRef | null;
  categoryCounts?: Record<number, number>;
}

export default function BlogCategoryPanel({ categories, activeCategory = null, categoryCounts }: BlogCategoryPanelProps) {
  const t = useTranslations("common.website.blog.categories");
  const tSidebar = useTranslations("common.website.blog.sidebar");

  return (
    <Box
      component="section"
      sx={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        minHeight: 0,
        maxHeight: "100%",
        overflow: "hidden",
        flex: 1,
        borderRadius: 2.5,
        border: "1px solid",
        borderColor: "divider",
        bgcolor: "background.paper",
        p: { xs: 2, sm: 2.25 },
      }}>
      <Box sx={{ mb: 1.75, display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
        <Box
          sx={{
            width: 28,
            height: 28,
            borderRadius: 1.25,
            display: "grid",
            placeItems: "center",
            bgcolor: "rgba(8,61,61,0.1)",
            color: TEAL,
            flexShrink: 0,
          }}>
          <CategoryOutlinedIcon sx={{ fontSize: 16 }} />
        </Box>
        <Box sx={{ minWidth: 0, flex: 1 }}>
          <Typography component="h2" sx={{ m: 0, fontSize: "0.9375rem", fontWeight: 700, color: "text.primary", letterSpacing: "-0.01em" }}>
            {tSidebar("categories")}
          </Typography>
        </Box>
        <Box
          component="span"
          sx={{
            display: "inline-flex",
            minWidth: 24,
            height: 22,
            alignItems: "center",
            justifyContent: "center",
            borderRadius: 999,
            px: 0.75,
            fontSize: "0.6875rem",
            fontWeight: 700,
            bgcolor: "rgba(8,61,61,0.1)",
            color: TEAL,
          }}>
          {categories.length}
        </Box>
      </Box>

      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.5, minHeight: 0, overflowY: "auto", overscrollBehavior: "contain" }}>
        {categories.map((category) => {
          const count = categoryCounts?.[category.id] ?? category.blogs_count;
          const isActive = activeCategory?.id === category.id;

          return (
            <Link key={category.id} href={PageUrls.Website.BlogCategory(category.slug)} style={{ textDecoration: "none" }}>
              <Box
                sx={{
                  display: "flex",
                  minHeight: 40,
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                  borderRadius: 1.5,
                  px: 1.5,
                  py: 0.75,
                  bgcolor: isActive ? "rgba(8,61,61,0.08)" : "transparent",
                  color: isActive ? TEAL : "text.secondary",
                  transition: "background-color 0.18s ease, color 0.18s ease",
                  "&:hover": {
                    bgcolor: isActive ? "rgba(8,61,61,0.12)" : "rgba(8,61,61,0.04)",
                    color: TEAL,
                  },
                }}>
                <Typography
                  component="span"
                  sx={{
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    fontSize: "0.8375rem",
                    fontWeight: isActive ? 700 : 500,
                    lineHeight: 1.35,
                    color: "inherit",
                  }}>
                  {category.name}
                </Typography>

                <Box sx={{ display: "flex", alignItems: "center", flexShrink: 0 }}>
                  {count != null ? (
                    <Box
                      component="span"
                      sx={{
                        display: "inline-flex",
                        minWidth: 24,
                        height: 22,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 999,
                        px: 0.75,
                        fontSize: "0.6875rem",
                        fontWeight: 600,
                        bgcolor: isActive ? "rgba(8,61,61,0.14)" : "grey.100",
                        color: isActive ? TEAL : "text.disabled",
                      }}>
                      {count}
                    </Box>
                  ) : null}
                </Box>
              </Box>
            </Link>
          );
        })}
      </Box>

      {/* {activeCategory ? (
        <Box sx={{ mt: 1.5, pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
          <Link href={PageUrls.Website.Home} style={{ textDecoration: "none" }}>
            <Box
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 0.5,
                fontSize: "0.75rem",
                fontWeight: 700,
                color: TEAL,
                "&:hover": { color: "#0a4f4f" },
              }}>
              {t("allCategories")}
              <ChevronLeftIcon sx={{ fontSize: 14, transform: (theme) => (theme.direction === "rtl" ? "none" : "scaleX(-1)") }} />
            </Box>
          </Link>
        </Box>
      ) : null} */}
    </Box>
  );
}
