import ProductsHub from "@/components/website/products/ProductsHub";
import ProductsListing from "@/components/website/products/ProductsListing";
import { redirect } from "@/i18n/routing";
import { validCategoryId } from "@/lib/products-hub";
import { getHubCategories, getHubProducts } from "@/lib/products-hub-server";
import { indexable, listingPath, listingQuery } from "@/lib/storefront";

type Props = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function parse(input: Awaited<Props['searchParams']>) {
  return listingQuery(new URLSearchParams(Object.entries(input).flatMap(([key, value]) =>
    typeof value === 'string' ? [[key, value]] : [])));
}

export async function generateMetadata({ searchParams }: Props) {
  return { robots: { index: indexable(parse(await searchParams)), follow: true } };
}

export default async function ProductsPage({ params, searchParams }: Props) {
  const [{ locale }, input] = await Promise.all([params, searchParams]);
  const query = parse(input);
  if (input.category_id !== undefined) {
    const id = validCategoryId(input.category_id);
    const categories = id ? await getHubCategories(locale, '1', id) : null;
    const category = categories?.data.find(item => String(item.id) === id);
    if (category) query.set('category', category.slug);
    if (!query.has('type')) query.set('type', 'ready');
    redirect({ href: listingPath(query), locale });
  }
  if (query.size || Object.keys(input).some(key => ['type', 'q', 'page', 'sort', 'category', 'color', 'size', 'designer',
    'style', 'topic', 'printable_on', 'discount', 'in_stock', 'min_price', 'max_price'].includes(key))) {
    return <ProductsListing />;
  }
  const [categories, latest, deals] = await Promise.all([
    getHubCategories(locale), getHubProducts(locale), getHubProducts(locale, true),
  ]);
  return <ProductsHub categories={categories?.data ?? null} latest={latest} deals={deals} />;
}
