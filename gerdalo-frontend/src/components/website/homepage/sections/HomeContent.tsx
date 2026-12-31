"use client";

import ChevronLeft from "@mui/icons-material/ChevronLeft";
import ChevronRight from "@mui/icons-material/ChevronRight";
import { Box, Button, IconButton, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useLocale, useTranslations } from "next-intl";
import { A11y, Navigation } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import Section from "@/components/website/ds/Section";
import ProductCard from "@/components/website/products/ProductCard";
import cardStyles from "@/components/website/products/ProductCard.module.css";
import { BlogPostThumbnail } from "@/components/website/blog/BlogPostThumbnail";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { formatBlogDate, getBlogImageUrl } from "@/lib/blog-utils";
import type { HomepageData } from "@/lib/homepage-server";
import { useReducedMotion } from "../useReducedMotion";

const sectionSpacing = { py: { xs: 3, md: 5 } };

export function LatestProducts({ products }: { products: NonNullable<HomepageData["products"]> }) {
  const t = useTranslations("common.website.home.latest");
  const { breakpoints, direction } = useTheme();
  const reducedMotion = useReducedMotion();
  const PreviousIcon = direction === "rtl" ? ChevronRight : ChevronLeft;
  const NextIcon = direction === "rtl" ? ChevronLeft : ChevronRight;

  if (!products.length) return null;

  return (
    <Section sx={sectionSpacing}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 2 }}>
        <Typography id="home-products-heading" component="h2" variant="h5" fontWeight={800}>{t("title")}</Typography>
        <Stack direction="row" sx={{ "@media (scripting: none)": { display: "none" }, "& .swiper-button-lock": { display: "none" } }}>
          <IconButton id="home-products-previous" aria-label={t("previous")}>
            <PreviousIcon />
          </IconButton>
          <IconButton id="home-products-next" aria-label={t("next")}>
            <NextIcon />
          </IconButton>
        </Stack>
      </Stack>
      <Box
        role="group"
        aria-labelledby="home-products-heading"
        sx={{
          "& .swiper-slide": { height: "auto" },
          "& .swiper:not(.swiper-initialized) .swiper-slide": {
            // Swiper sets width: 100% outside the MUI cascade layer.
            flexBasis: { xs: "calc(50% - 8px)", md: "calc((100% - 32px) / 3)", lg: "calc(25% - 12px)" },
            marginInlineEnd: "16px",
          },
        }}>
        <Swiper
          className={cardStyles.rail}
          key={direction}
          dir={direction}
          modules={[Navigation, A11y]}
          slidesPerView={2}
          breakpoints={{
            [breakpoints.values.md]: { slidesPerView: 3 },
            [breakpoints.values.lg]: { slidesPerView: 4 },
          }}
          spaceBetween={16}
          speed={reducedMotion ? 0 : 300}
          watchOverflow
          navigation={{ prevEl: "#home-products-previous", nextEl: "#home-products-next", addIcons: false }}
          a11y={{ prevSlideMessage: t("previous"), nextSlideMessage: t("next"), slideLabelMessage: "{{index}} / {{slidesLength}}" }}>
          {products.map(product => (
            <SwiperSlide key={product.id}>
              <ProductCard product={product} heading="h3" />
            </SwiperSlide>
          ))}
        </Swiper>
      </Box>
    </Section>
  );
}

export function LatestPosts({ posts }: { posts: NonNullable<HomepageData["posts"]> }) {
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
