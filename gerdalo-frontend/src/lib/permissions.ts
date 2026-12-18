/** Maps sidebar sections to the permission required to see them. */
export const SIDEBAR_PERMISSIONS = {
  dashboard: "dashboard.view",
  admins: "access.admins.view",
  roles: "access.roles.view",
  blogPosts: "blog.posts.view",
  blogCategories: "blog.categories.view",
  blogTags: "blog.tags.view",
  blogAuthors: "blog.authors.view",
  blogComments: "blog.comments.view",
  contactForms: "contact.view",
  notifications: "marketplace.notifications.send",
  homepageSettings: "pages.update",
  seoData: "seo.data.view",
  seoSettings: "seo.settings.view",
  seoRedirects: "seo.redirects.view",
  catalogCategories: "catalog.categories.view",
  catalogLanguages: "catalog.languages.view",
  catalogProducts: "catalog.products.view",
  catalogDesigns: "designers.designs.view",
  catalogTaxonomies: "catalog.taxonomies.view",
  catalogFilters: "catalog.filters.manage",
  designers: "designers.view",
  designerProductTypes: "designers.types.manage",
  designerProductReviews: "designers.products.view",
} as const;

export function hasPermission(
  permissions: string[] | undefined | null,
  required: string | string[] | undefined
): boolean {
  if (!required) return true;
  if (!permissions?.length) return false;
  const requiredList = Array.isArray(required) ? required : [required];
  return requiredList.some((name) => permissions.includes(name));
}

/** Dictionary key for a permission slug (`access.admins.view` → `access_admins_view`). */
export function permissionMessageKey(name: string): string {
  return name.replace(/\./g, "_");
}
