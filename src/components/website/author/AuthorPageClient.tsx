"use client";

import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { formatBlogDate } from "@/lib/blog-utils";
import { rewriteWordpressMediaUrl } from "@/lib/wordpress-media";
import { INK, MUTED, radii, SOFT, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import type { Blog, BlogAuthor } from "@/types/blog";

type Props = {
  author: BlogAuthor;
  posts: Blog[];
};

export default function AuthorPageClient({ author, posts }: Props) {
  const t = useTranslations("common.website.author");
  const locale = useLocale();

  return (
    <Box sx={{ bgcolor: WHITE, color: INK, fontFamily: "var(--fontFamily)", py: { xs: 5, md: 8 } }}>
      <Container maxWidth={false} sx={{ maxWidth: 900, px: { xs: 2.5, md: 4 } }}>
        <Typography
          component={Link}
          href={PageUrls.Website.About}
          sx={{ color: MUTED, fontSize: 13, textDecoration: "none", display: "inline-block", mb: 3, "&:hover": { color: INK } }}>
          {t("backToAbout")}
        </Typography>

        <Stack direction={{ xs: "column", sm: "row" }} spacing={3} alignItems={{ xs: "flex-start", sm: "center" }} sx={{ mb: 4 }}>
          <Box
            sx={{
              width: 120,
              height: 120,
              borderRadius: radii.md,
              overflow: "hidden",
              bgcolor: SOFT,
              flexShrink: 0,
            }}>
            {author.photo?.url && (
              <Box component="img" src={rewriteWordpressMediaUrl(author.photo.url) ?? author.photo.url} alt={author.name} sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
            )}
          </Box>
          <Box>
            <Typography component="h1" sx={{ fontWeight: 800, fontSize: { xs: 28, md: 34 }, mb: 0.5 }}>
              {author.name}
            </Typography>
            {author.job_title && (
              <Typography sx={{ color: MUTED, fontSize: 14, mb: 1.5 }}>{author.job_title}</Typography>
            )}
            <Typography sx={{ color: MUTED, fontSize: 15, lineHeight: 1.85, whiteSpace: "pre-line" }}>
              {author.bio || author.short_bio}
            </Typography>
          </Box>
        </Stack>

        <Typography component="h2" sx={{ fontWeight: 800, fontSize: 20, mb: 2.5 }}>
          {t("postsTitle")}
        </Typography>
        <Stack spacing={2}>
          {posts.map((post) => (
            <Box
              key={post.id}
              component={Link}
              href={PageUrls.Website.BlogPost(post.slug)}
              sx={{
                display: "block",
                p: 2.5,
                borderRadius: 2,
                bgcolor: SOFT,
                textDecoration: "none",
                color: INK,
                "&:hover": { boxShadow: `inset 0 0 0 1px ${YELLOW}` },
              }}>
              <Typography sx={{ fontWeight: 700, fontSize: 16, mb: 0.5 }}>{post.title}</Typography>
              <Typography sx={{ color: MUTED, fontSize: 13 }}>
                {post.published_at ? formatBlogDate(post.published_at, locale) : ""}
              </Typography>
            </Box>
          ))}
          {posts.length === 0 && <Typography sx={{ color: MUTED }}>—</Typography>}
        </Stack>
      </Container>
    </Box>
  );
}
