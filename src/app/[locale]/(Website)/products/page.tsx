import ProductsListing from "@/components/website/products/ProductsListing";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ category_id?: string | string[] }>;
}) {
  const { category_id } = await searchParams;
  const categoryId = typeof category_id === "string" && /^[1-9]\d*$/.test(category_id) &&
    Number.isSafeInteger(Number(category_id)) ? category_id : "";

  return <ProductsListing key={categoryId} categoryId={categoryId} />;
}
