import ProductsHub from "@/components/website/products/ProductsHub";
import { redirect } from "@/i18n/routing";
import { categoryProductsPath, validCategoryId } from "@/lib/products-hub";
import { getHubCategories, getHubProducts } from "@/lib/products-hub-server";

export default async function ProductsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ category_id?: string | string[] }>;
}) {
  const [{ locale }, { category_id }] = await Promise.all([params, searchParams]);
  const categoryId = validCategoryId(category_id);
  if (categoryId) redirect({ href: categoryProductsPath(categoryId), locale });

  const [categories, latest, deals] = await Promise.all([
    getHubCategories(locale), getHubProducts(locale), getHubProducts(locale, true),
  ]);
  return <ProductsHub categories={categories?.data ?? null} latest={latest} deals={deals} />;
}
