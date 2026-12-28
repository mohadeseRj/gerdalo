export const productsPath = "/products";
export const allProductsPath = "/products?type=ready";
export const designsPath = "/products?type=design";
export const categoriesPath = "/products?type=raw";
export const bestsellersPath = `${allProductsPath}&sort=bestseller`;
export const dealsPath = `${allProductsPath}&discount=1&sort=discount`;

export function validCategoryId(value: string | string[] | undefined): string {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) &&
    Number.isSafeInteger(Number(value)) ? value : "";
}

export function categoryProductsPath(slug: string, type = "raw"): string {
  return `/products?type=${type}&category=${encodeURIComponent(slug)}`;
}

export function hubProductParams({ categoryId = "", deals = false } = {}): URLSearchParams {
  const params = new URLSearchParams({ per_page: "12", purchasable: "1", sort: deals ? "discount" : "newest" });
  if (categoryId) params.set("category_id", categoryId);
  if (deals) params.set("discounted", "1");
  return params;
}
