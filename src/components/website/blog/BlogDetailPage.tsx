"use client";

import React, { useMemo } from "react";
import { Link } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import Accordion from "@mui/material/Accordion";
import AccordionSummary from "@mui/material/AccordionSummary";
import AccordionDetails from "@mui/material/AccordionDetails";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useLocale, useTranslations } from "next-intl";
import type { Blog, BlogCategory, BlogFaqPublic } from "@/types/blog";
import { PageUrls } from "@/lib/pages";
import { addBlogHeadingIds, buildBlogToc, formatBlogDate, getBlogImageUrl } from "@/lib/blog-utils";
import { rewriteWordpressMediaUrl } from "@/lib/wordpress-media";
import WebsiteBreadcrumbs from "@/components/website/WebsiteBreadcrumbs";
import BlogTableOfContents from "./BlogTableOfContents";
import BlogCategoryPanel from "./BlogCategoryPanel";
import { BlogPostComments } from "./BlogPostComments";
import ProductCard from "@/components/website/products/ProductCard";

interface BlogDetailPageProps {
  blog: Blog;
  faqs?: BlogFaqPublic[];
  categories?: BlogCategory[];
}

export default function BlogDetailPage({ blog, faqs = [], categories = [] }: BlogDetailPageProps) {
  const t = useTranslations("common.website.blog");
  const tBlog = useTranslations("common.app.blog");
  const locale = useLocale();
  const imageUrl = getBlogImageUrl(blog);
  const publishedAt = formatBlogDate(blog.published_at || blog.last_modified, locale);
  const articleHtml = useMemo(() => addBlogHeadingIds(blog.body, blog.toc !== undefined), [blog.body, blog.toc]);
  const tocItems = useMemo(() => blog.toc?.map(({ id, text, level }) => ({ id, title: text, level })) ?? buildBlogToc(articleHtml), [blog.toc, articleHtml]);
  const relatedPosts = blog.related_blogs ?? [];

  const sortedFaqs = faqs
    .slice()
    .sort((a, b) => {
      const sa = a.sort_order ?? Number.MAX_SAFE_INTEGER;
      const sb = b.sort_order ?? Number.MAX_SAFE_INTEGER;
      return sa === sb ? a.id - b.id : sa - sb;
    });

  return (
    <Box sx={{ mx: "auto", maxWidth: 1180, width: "100%", minWidth: 0, overflowX: "clip" }}>
      <Box sx={{ display: "grid", gap: 4, gridTemplateColumns: { lg: "minmax(0,1fr) 20rem" }, alignItems: "start" }}>
        <Box component="main" sx={{ minWidth: 0, maxWidth: "100%" }}>
          <WebsiteBreadcrumbs
            items={[
              { label: tBlog("blog"), href: PageUrls.Website.BlogList },
              { label: blog.title, href: PageUrls.Website.BlogPost(blog.slug) },
            ]}
          />
          <Box component="section">
            {imageUrl ? (
              <Box
                sx={{
                  position: "relative",
                  mb: 2.5,
                  width: "100%",
                  minWidth: 0,
                  maxWidth: "100%",
                  aspectRatio: "16 / 9",
                  overflow: "hidden",
                  borderRadius: "30px",
                  border: "1px solid",
                  borderColor: "divider",
                }}
              >
                <Box
                  component="img"
                  src={imageUrl}
                  alt={blog.title}
                  sx={{
                    position: "absolute",
                    inset: 0,
                    width: "100%",
                    height: "100% !important",
                    maxWidth: "none",
                    objectFit: "cover",
                    objectPosition: "center",
                    display: "block",
                  }}
                />
              </Box>
            ) : null}

            {publishedAt ? (
              <Typography sx={{ mb: { xs: 1.5, md: 1 }, mt: { xs: 3, md: 5 }, fontSize: { xs: "0.75rem", md: "0.875rem" }, lineHeight: 1.75, color: "text.secondary" }}>
                {t("publishedOn", { date: publishedAt })}
              </Typography>
            ) : null}

            {blog.author ? (
              <Stack direction="row" alignItems="center" sx={{ mb: 1.5, gap: 1.5 }}>
                {blog.author.photo?.url ? (
                  <Box
                    sx={{
                      width: 32,
                      height: 32,
                      borderRadius: "50%",
                      overflow: "hidden",
                      flexShrink: 0,
                      bgcolor: "grey.100",
                    }}>
                    <Box
                      component="img"
                      src={rewriteWordpressMediaUrl(blog.author.photo.url) ?? blog.author.photo.url}
                      alt={blog.author.name}
                      sx={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                  </Box>
                ) : null}
                <Typography sx={{ fontSize: "0.875rem", color: "text.secondary" }}>
                  <Box
                    component={Link}
                    href={PageUrls.Website.Author(blog.author.slug)}
                    sx={{ color: "primary.main", fontWeight: 600, textDecoration: "none", "&:hover": { textDecoration: "underline" } }}>
                    {blog.author.name}
                  </Box>
                </Typography>
              </Stack>
            ) : null}

            <Typography
              component="h1"
              sx={{
                mb: { xs: 1.5, md: 2 },
                borderBottom: "1px solid",
                borderColor: "divider",
                pb: { xs: 1.5, md: 2 },
                fontSize: { xs: "1.125rem", md: "1.375rem" },
                fontWeight: 500,
                lineHeight: 1.4,
              }}
            >
              {blog.title}
            </Typography>

            <BlogTableOfContents items={tocItems} />

            <Box
              className="blog-article blog-body"
              lang={locale}
              dir={locale === "fa" ? "rtl" : "ltr"}
              sx={{ mt: 2.5, minWidth: 0, maxWidth: "100%", wordBreak: "break-word" }}
              dangerouslySetInnerHTML={{ __html: articleHtml }}
            />

            {blog.tags?.length ? (
              <Box sx={{ mt: 3.5, display: "flex", flexWrap: "wrap", gap: "12px 12px" }}>
                {blog.tags.map((tag) => (
                  <Typography key={tag.id} sx={{ fontSize: "0.875rem", fontWeight: 500, color: "primary.main" }}>
                    # {tag.name}
                  </Typography>
                ))}
              </Box>
            ) : null}
          </Box>

          {sortedFaqs.length ? (
            <Box component="section" sx={{ mt: 5 }}>
              <Typography component="h2" sx={{ fontSize: "1.125rem", fontWeight: 600, lineHeight: 1.75 }}>
                {t("frequentlyAskedQuestions")}
              </Typography>
              <Box sx={{ mt: 3, mb: 5.5 }}>
                {sortedFaqs.map((faq) => (
                  <Accordion
                    key={faq.id}
                    disableGutters
                    elevation={0}
                    sx={{
                      border: "none",
                      boxShadow: "none",
                      "&:before": { display: "none" },
                      bgcolor: "transparent",
                    }}
                  >
                    <AccordionSummary id={`blog-faq-${faq.id}`} aria-controls={`blog-faq-answer-${faq.id}`} expandIcon={<ExpandMoreIcon />}>
                      <Typography sx={{ fontWeight: 500 }}>{faq.title}</Typography>
                    </AccordionSummary>
                    {faq.body ? (
                      <AccordionDetails>
                        <Typography sx={{ color: "text.secondary", lineHeight: 1.7 }}>{faq.body}</Typography>
                      </AccordionDetails>
                    ) : null}
                  </Accordion>
                ))}
              </Box>
            </Box>
          ) : null}

          {blog.products?.length ? (
            <Box component="section" sx={{ my: 5 }} aria-labelledby="blog-products">
              <Typography id="blog-products" component="h2" sx={{ mb: 2, fontSize: "1.125rem", fontWeight: 600 }}>{t("featuredProducts")}</Typography>
              <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", md: "repeat(3, minmax(0, 1fr))" } }}>
                {blog.products.map(product => <ProductCard key={product.id} product={product} heading="h3" />)}
              </Box>
            </Box>
          ) : null}
          <BlogPostComments blogId={blog.id} initialCount={blog.approved_comments_count} />
          {relatedPosts.length ? (
            <Box
              component="section"
              sx={{
                display: "flex",
                flexDirection: "column",
                minHeight: 0,
                mt: 5,
                overflow: "hidden",
                borderRadius: 2,
                border: "1px solid",
                borderColor: "divider",
                bgcolor: "background.paper",
                p: 2,
              }}
            >
              <Typography component="h2" sx={{ mb: 2, flexShrink: 0, fontSize: "0.875rem", fontWeight: 700 }}>
                {t("relatedArticles")}
              </Typography>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 1.75, minHeight: 0, alignItems: "stretch" }}>
                {relatedPosts.map((post) => {
                  const thumbUrl = getBlogImageUrl(post);
                  return (
                    <Box
                      key={post.id}
                      component={Link}
                      href={PageUrls.Website.BlogPost(post.slug)}
                      sx={{
                        display: "grid",
                        gridTemplateColumns: "minmax(0, 5.5rem) minmax(0, 1fr)",
                        gap: 1.25,
                        alignItems: "center",
                        textDecoration: "none",
                        color: "inherit",
                        "&:hover .sidebar-related-title": { color: "primary.main" },
                      }}
                    >
                      <Box
                        role={thumbUrl ? "img" : undefined}
                        aria-label={thumbUrl ? post.title : undefined}
                        sx={{
                          width: "100%",
                          minWidth: 0,
                          maxWidth: "100%",
                          aspectRatio: "16 / 9",
                          borderRadius: 1.5,
                          overflow: "hidden",
                          bgcolor: "grey.100",
                          flexShrink: 0,
                          alignSelf: "center",
                          ...(thumbUrl
                            ? {
                                backgroundImage: `url(${thumbUrl})`,
                                backgroundSize: "cover",
                                backgroundPosition: "center",
                                backgroundRepeat: "no-repeat",
                              }
                            : null),
                        }}
                      />
                      <Typography
                        className="sidebar-related-title"
                        title={post.title}
                        sx={{
                          display: "-webkit-box",
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: "vertical",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          fontSize: "0.8125rem",
                          fontWeight: 500,
                          lineHeight: 1.4,
                          color: "text.primary",
                          transition: "color 0.15s",
                        }}
                      >
                        {post.title}
                      </Typography>
                    </Box>
                  );
                })}
              </Box>
            </Box>
          ) : null}
        </Box>

        <Box
          component="aside"
          sx={{
            display: { xs: "none", lg: "flex" },
            flexDirection: "column",
            gap: 2.5,
            alignSelf: "start",
            position: "sticky",
            top: { xs: 80, md: 92 },
            maxHeight: { lg: "calc(100dvh - 112px)" },
            minHeight: 0,
          }}
        >
          {categories.length ? (
            <Box
              sx={{
                display: "flex",
                flexDirection: "column",
                minHeight: 0,
                flex: "1 1 auto",
                maxHeight: "calc(100dvh - 112px)",
              }}
            >
              <BlogCategoryPanel categories={categories} activeCategory={blog.category ?? null} />
            </Box>
          ) : null}


        </Box>
      </Box>
    </Box>
  );
}
