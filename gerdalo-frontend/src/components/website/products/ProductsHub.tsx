"use client";

import { useCallback, useEffect, useState } from "react";
import { Box, Breadcrumbs, Button, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import Image from "next/image";
import styles from "./ProductsHub.module.css";
import { productsWidth as hubWidth } from "./productsLayout";
import Section from "@/components/website/ds/Section";
import OfflineNotice from "@/components/common/OfflineNotice";
import { Link } from "@/i18n/routing";
import ProductCard from "./ProductCard";
import ProductsHubRow from "./ProductsHubRow";
import { categoryImage, HubCategoryCard } from "./ProductsHubCards";
import {
  allProductsPath, bestsellersPath, categoriesPath, dealsPath, designsPath, hubProductParams,
} from "@/lib/products-hub";
import { productService, type Category, type Product } from "@/services/productService";

const rows = ["hub-latest", "hub-categories", "hub-designs", "hub-bestsellers", "hub-deals"];
const productCard = (product: Product) => <ProductCard product={product} heading="h3" oneLine />;

/** Keeps the vertical position in the history entry, for the browser "back" button. */
function useReturnPosition() {
  useEffect(() => {
    const y = Number(window.history.state?.hubScroll);
    const frame = y ? requestAnimationFrame(() => window.scrollTo(0, y)) : 0;
    const save = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("a")) {
        window.history.replaceState({ ...window.history.state, hubScroll: window.scrollY }, "");
      }
    };
    document.addEventListener("click", save, true);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("click", save, true);
    };
  }, []);
}

export default function ProductsHub({ categories, latest, designs, bestsellers, deals }: {
  categories: Category[] | null;
  latest: Product[] | null;
  designs?: Product[];
  bestsellers?: Product[];
  deals?: Product[];
}) {
  const t = useTranslations("common.productsHub");
  const catalog = useTranslations("common.products");
  const locale = useLocale();
  const [empty, setEmpty] = useState<Record<string, boolean>>({});
  const onEmpty = useCallback((id: string, value: boolean) => {
    setEmpty(current => !!current[id] === value ? current : { ...current, [id]: value });
  }, []);
  useReturnPosition();

  // Only categories with a picture and at least one published raw model.
  const shown = categories?.filter(category => category.raw_count && categoryImage(category)).slice(0, 12);
  const nothing = rows.every(id => empty[id]);
  return (
    <Box className={styles.page}>
      <Section sx={hubWidth}>
        <Box className={styles.hero}>
          <Box>
            <Breadcrumbs aria-label={catalog("breadcrumb")} sx={{ mb: { xs: 2, md: 4 } }}>
              <Link href="/" prefetch={false}>{catalog("home")}</Link>
              <Typography aria-current="page">{catalog("breadcrumbProducts")}</Typography>
            </Breadcrumbs>
            <Typography component="h1" fontWeight={800} sx={{ fontSize: "clamp(2rem, 4vw, 3rem)", mb: 1 }}>
              {catalog("title")}
            </Typography>
            <Typography className={styles.subtitle} sx={{ fontSize: { xs: "1rem", md: "1.15rem" } }}>
              {t("subtitle")}
            </Typography>
          </Box>
          <Image src="/images/herosection/Sun-themed products on glass podiums.webp"
            alt="" width={1678} height={937} sizes="(max-width: 599px) 95vw, 45vw" priority />
        </Box>
      </Section>
      <Section component="div" sx={{ ...hubWidth, display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: { xs: 3, md: 4 } }}>
        {nothing && (
          <Stack alignItems="center" textAlign="center" sx={{ py: { xs: 4, md: 6 } }}>
            <Image
              src="/images/products/Layered frosted cards with sunny icons.webp"
              alt=""
              width={1163}
              height={735}
              sizes="(max-width: 400px) 50vw, 200px"
              style={{ width: "min(50vw, 200px)", height: "auto", objectFit: "contain" }}
            />
            <Typography component="h2" color="text.primary" fontWeight={700}
              sx={{ mt: 1.5, fontSize: { xs: "1.25rem", md: "1.5rem" } }}>
              {t("allEmpty")}
            </Typography>
            <Typography color="text.secondary" fontWeight={400}
              sx={{ mt: 1, fontSize: { xs: "0.875rem", md: "1rem" } }}>
              {t("allEmptyDescription")}
            </Typography>
            <Button component={Link} href="/" variant="outlined" startIcon={<HomeOutlinedIcon />}
              sx={{ mt: 3, minHeight: 44, px: 3.5, "--btn-bg": "transparent" }}>
              {t("backHome")}
            </Button>
          </Stack>
        )}
        <ProductsHubRow hub id="hub-latest" cacheKey={`hub-latest-${locale}`} title={t("latest")}
          href={allProductsPath}
          initial={latest ?? undefined} render={productCard}
          load={signal => productService.list(hubProductParams(), signal, locale).then(page => page.data)}
          errorMessage={t("productError")} onEmpty={onEmpty} />
        <ProductsHubRow hub categories subtitle={t("categorySubtitle")} id="hub-categories" cacheKey={`hub-categories-${locale}`} title={t("categories")} href={categoriesPath}
          initial={shown} render={category => <HubCategoryCard category={category} />}
          load={signal => productService.categories(signal, locale)
            .then(all => all.filter(category => category.raw_count && categoryImage(category)).slice(0, 12))}
          errorMessage={t("categoryError")} onEmpty={onEmpty} />
        <ProductsHubRow<Product> hub id="hub-designs" cacheKey={`hub-designs-${locale}`} title={t("designs")} initial={designs} href={designsPath}
          load={signal => productService.listing(new URLSearchParams({ type: "design", hub: "1" }), signal, locale).then(page => page.data)}
          render={design => <ProductCard product={{ ...design, kind: "design" }} heading="h3" oneLine />}
          errorMessage={t("designError")} onEmpty={onEmpty} />
        <Stack className={styles.banner} sx={{ p: { xs: 2, md: 2.5 }, flexDirection: { xs: "column", sm: "row" },
          gap: 2, justifyContent: "space-between", alignItems: { xs: "stretch", sm: "center" } }}>
          <Box>
            <Typography component="h2" variant="h5" fontWeight={800} mb={0.5} className={styles.accent}>{t("bannerTitle")}</Typography>
            <Typography className={styles.subtitle}>{t("bannerText")}</Typography>
          </Box>
          {/* F-273: the categories first; the product page then offers the three ways. */}
          <Button {...(shown?.length ? { href: "#hub-categories" } : { component: Link, href: categoriesPath })}
            variant="contained" sx={{ flexShrink: 0, minHeight: 48, borderRadius: "var(--radius-pill)" }}>{t("bannerTitle")}</Button>
        </Stack>
        {/* The server answers with nothing until three products have sold (F-097). */}
        <ProductsHubRow<Product> hub id="hub-bestsellers" cacheKey={`hub-bestsellers-${locale}`} title={t("bestsellers")}
          href={bestsellersPath} initial={bestsellers} render={productCard}
          load={signal => productService.listing(new URLSearchParams({ type: "ready", sort: "bestseller", hub: "1" }), signal, locale)
            .then(page => page.data)}
          errorMessage={t("productError")} onEmpty={onEmpty} />
        <ProductsHubRow<Product> hub id="hub-deals" cacheKey={`hub-deals-${locale}`} title={t("deals")} href={dealsPath} initial={deals}
          load={signal => productService.list(hubProductParams({ deals: true }), signal, locale).then(page => page.data)}
          render={productCard} errorMessage={t("productError")} onEmpty={onEmpty} />
      </Section>
      <OfflineNotice />
    </Box>
  );
}
