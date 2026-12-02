"use client";

import { Box, Button, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import Section from "@/components/website/ds/Section";
import ProductCard from "@/components/website/products/ProductCard";
import { productGrid } from "@/components/website/products/product-grid";
import { BlogPostThumbnail } from "@/components/website/blog/BlogPostThumbnail";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { DESIGNER_REGISTER_PATH } from "@/lib/redirects";
import { formatBlogDate, getBlogImageUrl } from "@/lib/blog-utils";
import type { HomepageData } from "@/lib/homepage-server";

const sectionSpacing = { py: { xs: 3, md: 5 } };

export function LatestProducts({ products }: { products: HomepageData["products"] }) {
  const t = useTranslations("common.website.home.latest");
  if (!products.length) return null;
  return (
    <Section sx={sectionSpacing}>
      <Typography id="home-products-heading" component="h2" variant="h5" fontWeight={800} mb={2}>{t("title")}</Typography>
      <Box sx={productGrid} role="group" aria-labelledby="home-products-heading">
        {products.map(product => <ProductCard key={product.id} product={product} heading="h3" />)}
      </Box>
    </Section>
  );
}

export function DesignerInvitation() {
  const t = useTranslations("common.website.home.invitation");
  return (
    <Section sx={sectionSpacing}>
      <Stack sx={{ p: { xs: 3, md: 5 }, flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "flex-start", md: "center" },
        justifyContent: "space-between", gap: 2, bgcolor: "var(--yellow-100)", color: "var(--ink-900)", borderRadius: "var(--radius-lg)" }}>
        <Box>
          <Typography component="h2" variant="h5" fontWeight={800} mb={1}>{t("title")}</Typography>
          <Typography>{t("description")}</Typography>
        </Box>
        <Button component={Link} href={DESIGNER_REGISTER_PATH} variant="dark" sx={{ flexShrink: 0, minHeight: 44 }}>{t("cta")}</Button>
      </Stack>
    </Section>
  );
}

export function LatestPosts({ posts }: { posts: HomepageData["posts"] }) {
  const t = useTranslations("common.website.home.blog");
  const locale = useLocale();
  if (!posts.length) return null;
  return (
    <Section sx={sectionSpacing}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 2 }}>
        <Typography id="home-blog-heading" component="h2" variant="h5" fontWeight={800}>{t("title")}</Typography>
        <Button component={Link} href={PageUrls.Website.BlogList}>{t("all")}</Button>
      </Stack>
      <Box role="group" aria-labelledby="home-blog-heading" sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(3, minmax(0, 1fr))" }, gap: 2 }}>
        {posts.map(post => (
          <Box component="article" key={post.id} sx={{ minWidth: 0, border: "1px solid var(--line)", borderRadius: "var(--radius-lg)",
            bgcolor: "var(--paper-0)", boxShadow: "var(--shadow-card)", overflow: "hidden" }}>
            <Box component={Link} href={PageUrls.Website.BlogPost(post.slug)} prefetch={false}
              sx={{ display: "block", height: "100%", color: "inherit", textDecoration: "none", "&:focus-visible": { outlineOffset: -3 } }}>
              <BlogPostThumbnail title="" imageUrl={getBlogImageUrl(post)} />
              <Box sx={{ p: 2 }}>
                <Typography component="h3" fontWeight={700} sx={{ overflowWrap: "anywhere" }}>{post.title}</Typography>
                <Typography component="time" dateTime={post.published_at ?? undefined} variant="body2" color="text.secondary">
                  {formatBlogDate(post.published_at, locale)}
                </Typography>
              </Box>
            </Box>
          </Box>
        ))}
      </Box>
    </Section>
  );
}
