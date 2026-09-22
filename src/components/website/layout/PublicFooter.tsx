"use client";

import React, { useEffect, useState } from "react";
import { Link } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";
import { PageUrls } from "@/lib/pages";
import { formatBlogDate } from "@/lib/blog-utils";
import { blogService } from "@/services/blogService";
import type { Blog } from "@/types/blog";
import SiteLogo from "@/components/website/SiteLogo";
import { FOOTER_LOGO_SRC } from "@/lib/branding";
import { Section } from "@/components/website/ds";
import { CREAM, CREAM_MUTED, PINE, radii, YELLOW } from "@/components/website/GerdaloUI";

const HEADING_SX = { color: CREAM, fontWeight: 800, fontSize: 15, mb: 2.5 } as const;

const LINK_SX = {
  color: CREAM_MUTED,
  fontSize: 14,
  textDecoration: "none",
  width: "fit-content",
  transition: "color 0.2s",
  "&:hover": { color: YELLOW },
} as const;

const FOOTER_LATEST_COUNT = 5;

export default function PublicFooter() {
  const t = useTranslations("common.website.footer");
  const tHome = useTranslations("common.website.home");
  const locale = useLocale();
  const [latestPosts, setLatestPosts] = useState<Blog[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await blogService.list(locale, { per_page: FOOTER_LATEST_COUNT, page: 1 });
        if (!cancelled) setLatestPosts(res.data?.data ?? []);
      } catch {
        if (!cancelled) setLatestPosts([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locale]);

  const quickLinks = [
    { label: t("columns.quickLinks.about"), href: PageUrls.Website.About },
    { label: t("columns.quickLinks.contact"), href: PageUrls.Website.Contact },
    { label: t("columns.quickLinks.writeRequest"), href: PageUrls.Website.Contact },
  ];

  return (
    <Box component="footer" sx={{ bgcolor: PINE, mt: 8 }}>
      <Section component="div" sx={{ pt: { xs: 6, md: 8 }, pb: 3.5 }}>
        <Grid container spacing={{ xs: 5, md: 6 }}>
          <Grid size={{ xs: 12, md: 5 }}>
            <Box
              component={Link}
              href={PageUrls.Website.Home}
              aria-label={t("aboutTitle")}
              sx={{
                display: "inline-block",
                bgcolor: CREAM,
                borderRadius: radii.md,
                px: 2,
                py: 1.2,
                mb: 3,
                transform: "rotate(-2deg)",
                boxShadow: "0 8px 22px rgba(0,0,0,0.25)",
              }}>
              <SiteLogo src={FOOTER_LOGO_SRC} imageHeight={44} />
            </Box>
            <Typography sx={{ color: CREAM_MUTED, fontSize: 14, lineHeight: 2.1, maxWidth: 380 }}>
              {t("description")}
            </Typography>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography sx={HEADING_SX}>{t("columns.quickLinks.title")}</Typography>
            <Stack spacing={1.6}>
              {quickLinks.map((link) => (
                <Typography key={link.label} component={Link} href={link.href} sx={LINK_SX}>
                  {link.label}
                </Typography>
              ))}
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 4 }}>
            <Typography sx={{ ...HEADING_SX, color: YELLOW }}>{tHome("latestPosts")}</Typography>
            <Stack>
              {latestPosts.map((post, index) => (
                <Box
                  key={post.id}
                  sx={{
                    py: 1.25,
                    borderBottom:
                      index < latestPosts.length - 1 ? "1px dashed rgba(248,241,226,0.18)" : "none",
                  }}>
                  <Typography
                    component={Link}
                    href={PageUrls.Website.BlogPost(post.slug)}
                    sx={{
                      color: "rgba(186, 214, 232, 0.95)",
                      fontSize: 13.5,
                      fontWeight: 600,
                      lineHeight: 1.7,
                      textDecoration: "none",
                      display: "block",
                      "&:hover": { color: YELLOW },
                    }}>
                    {post.title}
                  </Typography>
                  <Typography sx={{ color: "rgba(248,241,226,0.45)", fontSize: 12, mt: 0.35 }}>
                    {formatBlogDate(post.published_at || post.last_modified || null, locale)}
                  </Typography>
                </Box>
              ))}
              {latestPosts.length === 0 && (
                <Typography sx={{ color: CREAM_MUTED, fontSize: 13 }}>—</Typography>
              )}
            </Stack>
          </Grid>
        </Grid>

        <Box
          sx={{
            borderTop: "1px solid rgba(248,241,226,0.12)",
            mt: { xs: 5, md: 6 },
            pt: 3,
            textAlign: "center",
          }}>
          <Typography sx={{ color: CREAM_MUTED, fontSize: 12.5 }}>
            {t("copyright")}
          </Typography>
        </Box>
      </Section>
    </Box>
  );
}
