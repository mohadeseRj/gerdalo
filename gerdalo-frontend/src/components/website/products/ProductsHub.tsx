"use client";

import { useCallback, useEffect, useState } from "react";
import { Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import CatalogListingHero from "@/components/website/ds/CatalogListingHero";
import Section from "@/components/website/ds/Section";
import OfflineNotice from "@/components/common/OfflineNotice";
import { Link } from "@/i18n/routing";
import ProductCard from "./ProductCard";
import ProductsHubRow from "./ProductsHubRow";
import { categoryImage, HubCategoryCard } from "./ProductsHubCards";
import {
  allProductsPath, bestsellersPath, categoriesPath, categoryProductsPath, dealsPath, designsPath, hubProductParams,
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

export default function ProductsHub({ categories, latest }: {
  categories: Category[] | null;
  latest: Product[] | null;
}) {
  const t = useTranslations("common.productsHub");
  const catalog = useTranslations("common.products");
  const locale = useLocale();
  const [categoryId, setCategoryId] = useState("");
  const [empty, setEmpty] = useState<Record<string, boolean>>({});
  const onEmpty = useCallback((id: string, value: boolean) => {
    setEmpty(current => !!current[id] === value ? current : { ...current, [id]: value });
  }, []);
  useReturnPosition();

  // Only categories with a picture and at least one published raw model.
  const shown = categories?.filter(category => category.raw_count && categoryImage(category)).slice(0, 12);
  const nothing = rows.every(id => empty[id]);
  const selected = categories?.find(item => String(item.id) === categoryId);

  const filters = !!categories?.length && (
    <Stack direction="row" role="group" aria-label={t("categoryFilters")} sx={{
      gap: 1, overflowX: "auto", px: 0.5, py: 0.75, mb: 0.75,
      "& .MuiChip-root": { flexShrink: 0, minHeight: 36 },
    }}>
      {[{ value: "", label: t("allCategories") }, ...categories.map(category => ({
        value: String(category.id), label: category.name,
      }))].map(({ value, label }) => (
        <Chip key={value} component="button" type="button" label={label} aria-pressed={categoryId === value}
          color={categoryId === value ? "primary" : "default"} variant={categoryId === value ? "filled" : "outlined"}
          onClick={() => setCategoryId(value)} />
      ))}
    </Stack>
  );

  return (
    <Box sx={{ bgcolor: "var(--paper-0)", pb: { xs: 12, md: 7 } }}>
      <CatalogListingHero breadcrumb={catalog("breadcrumb")} home={catalog("home")}
        current={catalog("breadcrumbProducts")} title={catalog("title")} subtitle={catalog("subtitle")} />
      <Section component="div" sx={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: { xs: 2, md: 3 } }}>
        {nothing && <Paper variant="outlined" sx={{ p: 4, textAlign: "center" }}>
          <Typography mb={1}>{t("allEmpty")}</Typography>
          <Button component={Link} href="/" variant="soft" sx={{ minHeight: 44 }}>{t("backHome")}</Button>
        </Paper>}
        <ProductsHubRow id="hub-latest" cacheKey={`hub-latest-${locale}-${categoryId}`} title={t("latest")}
          href={selected ? categoryProductsPath(selected.slug, "ready") : allProductsPath}
          initial={categoryId || latest === null ? undefined : latest} render={productCard} filters={filters}
          load={signal => productService.list(hubProductParams({ categoryId }), signal, locale).then(page => page.data)}
          errorMessage={t("productError")} emptyMessage={categoryId ? t("emptyLatest") : undefined} onEmpty={onEmpty} />
        <ProductsHubRow id="hub-categories" cacheKey={`hub-categories-${locale}`} title={t("categories")} href={categoriesPath}
          initial={shown} render={category => <HubCategoryCard category={category} />}
          load={signal => productService.categories(signal, locale)
            .then(all => all.filter(category => category.raw_count && categoryImage(category)).slice(0, 12))}
          errorMessage={t("categoryError")} onEmpty={onEmpty} />
        <ProductsHubRow<Product> id="hub-designs" cacheKey={`hub-designs-${locale}`} title={t("designs")} href={designsPath}
          load={signal => productService.listing(new URLSearchParams({ type: "design", hub: "1" }), signal, locale).then(page => page.data)}
          render={design => <ProductCard product={{ ...design, kind: "design" }} heading="h3" oneLine />}
          errorMessage={t("designError")} onEmpty={onEmpty} />
        <Stack sx={{ p: { xs: 2, md: 4 }, flexDirection: { xs: "column", md: "row" }, gap: 2, justifyContent: "space-between",
          alignItems: { xs: "flex-start", md: "center" }, bgcolor: "var(--yellow-100)", color: "var(--ink-900)", borderRadius: "var(--radius-lg)" }}>
          <Box>
            <Typography component="h2" variant="h5" fontWeight={800} mb={0.5}>{t("bannerTitle")}</Typography>
            <Typography>{t("bannerText")}</Typography>
          </Box>
          {/* F-273: the categories first; the product page then offers the three ways. */}
          <Button {...(shown?.length ? { href: "#hub-categories" } : { component: Link, href: categoriesPath })}
            variant="dark" sx={{ flexShrink: 0, minHeight: 44 }}>{t("bannerTitle")}</Button>
        </Stack>
        {/* The server answers with nothing until three products have sold (F-097). */}
        <ProductsHubRow<Product> id="hub-bestsellers" cacheKey={`hub-bestsellers-${locale}`} title={t("bestsellers")}
          href={bestsellersPath} render={productCard}
          load={signal => productService.listing(new URLSearchParams({ type: "ready", sort: "bestseller", hub: "1" }), signal, locale)
            .then(page => page.data)}
          errorMessage={t("productError")} onEmpty={onEmpty} />
        <ProductsHubRow<Product> id="hub-deals" cacheKey={`hub-deals-${locale}`} title={t("deals")} href={dealsPath}
          load={signal => productService.list(hubProductParams({ deals: true }), signal, locale).then(page => page.data)}
          render={productCard} errorMessage={t("productError")} onEmpty={onEmpty} />
      </Section>
      <OfflineNotice />
    </Box>
  );
}
