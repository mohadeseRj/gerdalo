import { Alert, Box, Button, Stack, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import ProductsListing from "@/components/website/products/ProductsListing";
import ProductsHubGallery, { ProductsHubLink } from "@/components/website/products/ProductsHubGallery";
import { HubCategoryCard } from "@/components/website/products/ProductsHubCards";
import { categoriesPath, validCategoryId } from "@/lib/products-hub";
import { getHubCategories } from "@/lib/products-hub-server";

type Query = Record<"category_id" | "sort" | "discounted" | "view" | "page", string | string[] | undefined>;

async function CategoryGallery({ locale, page }: { locale: string; page: number }) {
  const [t, labels, result] = await Promise.all([
    getTranslations("common.productsHub"), getTranslations("common.products"), getHubCategories(locale, String(page)),
  ]);
  return <ProductsHubGallery title={t("categories")}>
    {result === null ? (
      <Alert severity="error" action={<Button component="a" href={`?view=categories&page=${page}`}>{labels("retry")}</Button>}>
        {t("categoryError")}
      </Alert>
    ) : result.data.length ? (
      <Box sx={{ display: "grid", gap: 1.5, gridTemplateColumns: "repeat(auto-fill, minmax(min(100%, 9rem), 1fr))" }}>
        {result.data.map(category => <HubCategoryCard key={category.id} category={category} />)}
      </Box>
    ) : <Typography>{t("emptyCategories")}</Typography>}
    {result && (page > 1 || page < result.last_page) && (
      <Stack component="nav" direction="row" spacing={1} aria-label={labels("pagination")} sx={{ mt: 2 }}>
        {page > 1 && <ProductsHubLink href={`${categoriesPath}&page=${page - 1}`}>{labels("previous")}</ProductsHubLink>}
        {page < result.last_page && <ProductsHubLink href={`${categoriesPath}&page=${page + 1}`}>{labels("next")}</ProductsHubLink>}
      </Stack>
    )}
  </ProductsHubGallery>;
}

export default async function AllProductsPage({
  params, searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Partial<Query>>;
}) {
  const [query, { locale }, t] = await Promise.all([searchParams, params, getTranslations("common.productsHub")]);

  if (query.view === "categories") {
    const page = Math.min(Number(validCategoryId(query.page)) || 1, 1000000);
    return <CategoryGallery locale={locale} page={page} />;
  }
  if (query.view === "bestsellers") {
    return <ProductsHubGallery title={t("bestsellers")}>
      <Typography color="text.secondary">{t("emptyBestsellers")}</Typography>
    </ProductsHubGallery>;
  }

  const categoryId = validCategoryId(query.category_id);
  const deals = query.discounted === "1";
  const initialSort = deals || query.sort === "discount" ? "discount" : "newest";
  return <ProductsListing key={`${categoryId}-${initialSort}-${deals}`} categoryId={categoryId}
    initialSort={initialSort} deals={deals} />;
}
