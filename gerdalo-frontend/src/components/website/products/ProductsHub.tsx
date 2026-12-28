"use client";

import { useEffect, useState, useTransition } from "react";
import { Box, Button, Chip, Stack, Typography } from "@mui/material";
import { SectionError, SectionLoading } from "@/components/common/SectionFeedback";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { SwiperSlide } from "swiper/react";
import CatalogListingHero from "@/components/website/ds/CatalogListingHero";
import Section from "@/components/website/ds/Section";
import ProductCard from "./ProductCard";
import ProductsHubRow from "./ProductsHubRow";
import { HubCategoryCard, HubDesignCard } from "./ProductsHubCards";
import { featuredDesigns, type FeaturedDesignId } from "@/lib/featured-designs";
import {
  allProductsPath, bestsellersPath, categoriesPath, categoryProductsPath, dealsPath, designsPath, hubProductParams,
} from "@/lib/products-hub";
import { productService, type Category, type Product } from "@/services/productService";

function ProductRowStatus({ message }: { message: string }) {
  return <Typography role="status" color="text.secondary" sx={{ py: 2, px: 0.5 }}>{message}</Typography>;
}

function ProductsHubError({ message, onRetry, pending = false }: {
  message: string;
  onRetry: () => void;
  pending?: boolean;
}) {
  const t = useTranslations("common.products");
  return <SectionError message={message} retry={onRetry} retryLabel={t("retry")} pending={pending} />;
}

function productSlides(products: Product[] | null) {
  return (products ?? []).map(product => (
    <SwiperSlide key={product.id}><ProductCard product={product} heading="h3" /></SwiperSlide>
  ));
}

function LatestProductsRow({ initial, categories }: { initial: Product[] | null; categories: Category[] }) {
  const locale = useLocale();
  const t = useTranslations("common.productsHub");
  const [categoryId, setCategoryId] = useState("");
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<Product[] | null>();
  const useInitial = !categoryId && (!retry || initial !== null);
  const products = useInitial ? initial : result;

  useEffect(() => {
    if (useInitial) return;
    const request = new AbortController();
    productService.list(hubProductParams({ categoryId }), request.signal, locale)
      .then(page => { if (!request.signal.aborted) setResult(page.data); })
      .catch(() => { if (!request.signal.aborted) setResult(null); });
    return () => request.abort();
  }, [categoryId, locale, retry, useInitial]);

  const selectCategory = (id: string) => {
    if (id === categoryId) return;
    setResult(undefined);
    setCategoryId(id);
  };

  const filters = categories.length > 0 && (
    <Stack direction="row" role="group" aria-label={t("categoryFilters")} sx={{
      gap: 1, overflowX: "auto", px: 0.5, py: 0.75, mb: 0.75,
      "& .MuiChip-root": { flexShrink: 0, minHeight: 36 },
    }}>
      {[{ value: "", label: t("allCategories") }, ...categories.map(category => ({
        value: String(category.id), label: category.name,
      }))].map(({ value, label }) => (
        <Chip key={value} component="button" type="button" label={label} aria-pressed={categoryId === value}
          color={categoryId === value ? "primary" : "default"} variant={categoryId === value ? "filled" : "outlined"}
          onClick={() => selectCategory(value)} />
      ))}
    </Stack>
  );

  return <ProductsHubRow id="hub-latest" title={t("latest")}
    href={categoryId ? categoryProductsPath(categories.find(item => String(item.id) === categoryId)?.slug ?? "", "ready") : allProductsPath}
    slides={productSlides(products ?? null)} filters={filters} slideSet={categoryId}
    status={products === undefined ? (
      <SectionLoading label={t("loadingProducts")} layout={{ flexDirection: "row", gap: 1.5, overflow: "hidden" }}
        item={{ flexShrink: 0, width: { xs: "10rem", sm: "12rem" }, height: 190 }} />
    ) : products === null ? (
      <ProductsHubError message={t("productError")} onRetry={() => { setResult(undefined); setRetry(value => value + 1); }} />
    ) : <ProductRowStatus message={t("emptyLatest")} />} />;
}

export default function ProductsHub({ categories, latest, deals }: {
  categories: Category[] | null;
  latest: Product[] | null;
  deals: Product[] | null;
}) {
  const t = useTranslations("common.productsHub");
  const catalog = useTranslations("common.products");
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const refresh = () => startTransition(() => router.refresh());
  const designIds = Object.keys(featuredDesigns) as FeaturedDesignId[];

  return (
    <Box sx={{ bgcolor: "var(--paper-0)", pb: { xs: 4, md: 7 } }}>
      <CatalogListingHero breadcrumb={catalog("breadcrumb")} home={catalog("home")}
        current={catalog("breadcrumbProducts")} title={catalog("title")} subtitle={catalog("subtitle")} />
      <Section component="div" sx={{ display: "grid", gap: { xs: 2, md: 3 } }}>
        <LatestProductsRow initial={latest} categories={categories ?? []} />
        <ProductsHubRow id="hub-categories" title={t("categories")} href={categoriesPath} size="compact"
          slides={(categories ?? []).map(category => (
            <SwiperSlide key={category.id}><HubCategoryCard category={category} /></SwiperSlide>
          ))}
          status={categories === null ? <ProductsHubError message={t("categoryError")} onRetry={refresh} pending={pending} />
            : <ProductRowStatus message={t("emptyCategories")} />} />
        <ProductsHubRow id="hub-designs" title={t("designs")} href={designsPath} size="design"
          slides={designIds.map(id => <SwiperSlide key={id}><HubDesignCard id={id} /></SwiperSlide>)} />
        <ProductsHubRow id="hub-bestsellers" title={t("bestsellers")} href={bestsellersPath}
          slides={[]} status={<ProductRowStatus message={t("emptyBestsellers")} />} />
        <ProductsHubRow id="hub-deals" title={t("deals")} href={dealsPath} slides={productSlides(deals)}
          status={deals === null ? <ProductsHubError message={t("productError")} onRetry={refresh} pending={pending} />
            : <ProductRowStatus message={t("emptyDeals")} />} />
      </Section>
    </Box>
  );
}
