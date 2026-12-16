export const productsPath = "/products";
export const allProductsPath = "/products/all";
export const designsPath = "/designs";
export const categoriesPath = `${allProductsPath}?view=categories`;
export const bestsellersPath = `${allProductsPath}?view=bestsellers`;
export const dealsPath = `${allProductsPath}?sort=discount&discounted=1`;

export function validCategoryId(value: string | string[] | undefined): string {
  return typeof value === "string" && /^[1-9]\d*$/.test(value) &&
    Number.isSafeInteger(Number(value)) ? value : "";
}

export function categoryProductsPath(categoryId: number | string): string {
  return `${allProductsPath}?category_id=${categoryId}`;
}

export function hubProductParams({ categoryId = "", deals = false } = {}): URLSearchParams {
  const params = new URLSearchParams({ per_page: "12", purchasable: "1", sort: deals ? "discount" : "newest" });
  if (categoryId) params.set("category_id", categoryId);
  if (deals) params.set("discounted", "1");
  return params;
}
