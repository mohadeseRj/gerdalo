"use client";

import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Pagination from "@mui/material/Pagination";
import PaginationItem from "@mui/material/PaginationItem";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { CameraDoodle, CategoryTag, PostMeta, Section, SectionHeading, SurfaceCard } from "@/components/website/ds";
import { BORDER, DASHED_DIVIDER, INK, MUTED, radii, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import { formatBlogDate, getBlogImageUrl } from "@/lib/blog-utils";
import type { Blog, BlogCategory, BlogLatestComment } from "@/types/blog";

type Props = {
  posts: Blog[];
  page?: number;
  lastPage?: number;
  categories: BlogCategory[];
  latestComments: BlogLatestComment[];
};

function homePostsHref(page: number) {
  const hash = "#latest-posts";
  if (page <= 1) return `${PageUrls.Website.Home}${hash}`;
  return `${PageUrls.Website.Home}?page=${page}${hash}`;
}

function formatCount(locale: string, value: number) {
  try {
    return new Intl.NumberFormat(locale === "fa" ? "fa-IR" : locale).format(value);
  } catch {
    return String(value);
  }
}

function stripHtml(html: string) {
  return html
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export default function FeedSection({ posts, page = 1, lastPage = 1, categories, latestComments }: Props) {
  const t = useTranslations("common.website.home");
  const locale = useLocale();

  return (
    <Section sx={{ py: { xs: 5, md: 8 } }}>
      <Box id="latest-posts" sx={{ scrollMarginTop: 96 }}>
      <Grid container spacing={{ xs: 4, md: 5 }}>
        <Grid size={{ xs: 12, md: 8 }} sx={{ order: { xs: 1, md: 1 } }}>
          <Box sx={{ mb: 3.5 }}>
            <SectionHeading variant="plain">{t("latestPosts")}</SectionHeading>
          </Box>

          <Stack spacing={2.5}>
            {posts.map((post, index) => {
              const imageUrl = getBlogImageUrl(post);
              return (
              <Box
                key={post.id}
                sx={{
                  display: "flex",
                  flexDirection: { xs: "column", sm: "row" },
                  gap: 2,
                  minWidth: 0,
                  p: { xs: 2, sm: 2.5 },
                  border: `1px solid ${BORDER}`,
                  borderRadius: radii.lg,
                  bgcolor: WHITE,
                }}>
                <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", order: { xs: 2, sm: 1 } }}>
                  {post.category?.name && (
                    <Box sx={{ mb: 1.4 }}>
                      <CategoryTag label={post.category.name} seed={index} href={PageUrls.Website.BlogCategory(post.category.slug)} />
                    </Box>
                  )}
                  <Typography
                    component={Link}
                    href={PageUrls.Website.BlogPost(post.slug)}
                    sx={{
                      color: INK,
                      fontWeight: 800,
                      fontSize: { xs: 16, md: 17.5 },
                      lineHeight: 1.6,
                      textDecoration: "none",
                      display: "block",
                      mb: 1,
                      "&:hover": { color: YELLOW },
                    }}>
                    {post.title}
                  </Typography>
                  <Typography
                    sx={{
                      color: MUTED,
                      fontSize: 13.5,
                      lineHeight: 1.9,
                      mb: 1.5,
                      display: "-webkit-box",
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: "vertical",
                      overflow: "hidden",
                    }}>
                    {stripHtml(post.summary || "")}
                  </Typography>
                  <Box sx={{ mt: "auto" }}>
                    <PostMeta date={formatBlogDate(post.published_at, locale)} commentsCount={post.approved_comments_count} locale={locale} />
                  </Box>
                </Box>

                <Box
                  component={Link}
                  href={PageUrls.Website.BlogPost(post.slug)}
                  sx={{
                    position: "relative",
                    flexShrink: 0,
                    width: { xs: "100%", sm: 250 },
                    minWidth: 0,
                    maxWidth: { xs: "100%", sm: 250 },
                    aspectRatio: "16 / 9",
                    borderRadius: radii.md,
                    overflow: "hidden",
                    display: "block",
                    bgcolor: "rgba(41,37,29,0.06)",
                    order: { xs: 1, sm: 2 },
                  }}>
                  {imageUrl ? (
                    <Box
                      component="img"
                      src={imageUrl}
                      alt=""
                      sx={{
                        position: "absolute",
                        inset: 0,
                        width: "100%",
                        height: "100%",
                        maxWidth: "100%",
                        objectFit: "cover",
                        objectPosition: "center",
                        display: "block",
                      }}
                    />
                  ) : null}
                </Box>
              </Box>
              );
            })}
            {posts.length === 0 && <Typography sx={{ color: MUTED, py: 4 }}>—</Typography>}
          </Stack>
          {lastPage > 1 ? (
            <Box sx={{ display: "flex", justifyContent: "center", mt: 4.5 }}>
              <Pagination
                page={page}
                count={lastPage}
                siblingCount={1}
                boundaryCount={1}
                shape="rounded"
                renderItem={(item) => {
                  const clickable =
                    !item.disabled && (item.type === "page" || item.type === "previous" || item.type === "next");
                  return (
                    <PaginationItem
                      {...item}
                      {...(clickable ? { component: Link, href: homePostsHref(item.page ?? 1) } : {})}
                    />
                  );
                }}
                sx={{
                  "& .MuiPaginationItem-root": {
                    fontWeight: 700,
                    fontSize: 14,
                    color: INK,
                    minWidth: 38,
                    height: 38,
                    borderRadius: "10px",
                    border: `1px solid ${BORDER}`,
                    bgcolor: WHITE,
                    "&.Mui-selected": {
                      bgcolor: YELLOW,
                      borderColor: YELLOW,
                      color: INK,
                      "&:hover": { bgcolor: "#d4922e" },
                    },
                    "&.Mui-disabled": { opacity: 0.38 },
                    "&:hover": { bgcolor: "rgba(233,162,59,0.14)" },
                  },
                }}
              />
            </Box>
          ) : null}
        </Grid>

        <Grid size={{ xs: 12, md: 4 }} sx={{ order: { xs: 2, md: 2 } }}>
          <Box
            sx={{
              position: { md: "sticky" },
              top: { md: 92 },
            }}
          >
          <SurfaceCard sx={{ position: "relative", pb: { xs: 7, md: 8 }, overflow: "hidden" }}>
            <Typography component="h3" sx={{ color: INK, fontWeight: 800, fontSize: 17, mb: 2 }}>
              {t("categories")}
            </Typography>
            <Stack>
              {categories.map((cat, index) => (
                <Stack
                  key={cat.id}
                  component={Link}
                  href={PageUrls.Website.BlogCategory(cat.slug)}
                  direction="row"
                  justifyContent="space-between"
                  alignItems="center"
                  sx={{
                    textDecoration: "none",
                    color: INK,
                    py: 1.4,
                    borderBottom: index < categories.length - 1 ? DASHED_DIVIDER : "none",
                    "&:hover": { color: YELLOW },
                  }}>
                  <Typography sx={{ fontSize: 14, fontWeight: 600 }}>{cat.name}</Typography>
                  <Typography sx={{ fontSize: 13, fontWeight: 700, color: MUTED }}>{formatCount(locale, cat.blogs_count ?? 0)}</Typography>
                </Stack>
              ))}
              {categories.length === 0 && <Typography sx={{ color: MUTED, fontSize: 13 }}>—</Typography>}
            </Stack>
            <CameraDoodle
              sx={{
                position: "absolute",
                bottom: 12,
                left: "50%",
                transform: "translateX(-50%)",
                width: 96,
                "& svg": { width: "100%", height: "auto" },
              }}
            />
          </SurfaceCard>

          <SurfaceCard sx={{ mt: 3 }}>
            <Typography component="h3" sx={{ color: INK, fontWeight: 800, fontSize: 17, mb: 2 }}>
              {t("latestComments")}
            </Typography>
            <Stack>
              {latestComments.map((comment, index) => {
                const href = comment.blog?.slug ? `${PageUrls.Website.BlogPost(comment.blog.slug)}#comment-${comment.id}` : null;
                const excerpt = stripHtml(comment.body);
                const text = (
                  <Typography sx={{ fontSize: 13, lineHeight: 1.9, color: MUTED }}>
                    <Box component="span" className="comment-author" sx={{ color: INK, fontWeight: 700, transition: "color 0.15s" }}>
                      {comment.name}
                      {comment.last_name ? ` ${comment.last_name}` : ""}
                    </Box>
                    {" — "}
                    {excerpt.slice(0, 80)}
                    {excerpt.length > 80 ? "…" : ""}
                  </Typography>
                );

                return (
                  <Box
                    key={comment.id}
                    sx={{
                      py: 1.6,
                      borderBottom: index < latestComments.length - 1 ? DASHED_DIVIDER : "none",
                    }}>
                    {href ? (
                      <Box
                        component={Link}
                        href={href}
                        sx={{
                          textDecoration: "none",
                          display: "block",
                          "&:hover .comment-author": { color: YELLOW },
                        }}>
                        {text}
                      </Box>
                    ) : (
                      text
                    )}
                  </Box>
                );
              })}
              {latestComments.length === 0 && <Typography sx={{ color: MUTED, fontSize: 13 }}>—</Typography>}
            </Stack>
          </SurfaceCard>
          </Box>
        </Grid>
      </Grid>
      </Box>
    </Section>
  );
}
