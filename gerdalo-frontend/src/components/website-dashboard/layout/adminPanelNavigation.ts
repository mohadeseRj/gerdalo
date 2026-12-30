import { PageUrls } from "@/lib/pages";
import { hasPermission, SIDEBAR_PERMISSIONS } from "@/lib/permissions";
import type { MenuBadgesData } from "@/services/websiteMenuBadgesService";
import type { PanelLink, PanelNavigation } from "@/components/panel/PanelSidebar";

type AdminLink = Omit<PanelLink, "label" | "badge"> & {
  titleKey: string;
  badgeKey?: keyof MenuBadgesData;
  permission?: string | string[];
};

const ORDER_LINKS: AdminLink[] = [
  { href: PageUrls.WebsiteDashboard.Orders, titleKey: "sidebar.orders", badgeKey: "orders", icon: "local_shipping", permission: "panel.orders.view" },
  { href: PageUrls.WebsiteDashboard.DesignOrders, titleKey: "sidebar.designOrders", badgeKey: "design_orders", icon: "draw", permission: "panel.custom_orders.view" },
];

const OVERVIEW_LINKS: AdminLink[] = [
  {
    href: PageUrls.WebsiteDashboard.Shipping,
    titleKey: "sidebar.shippingMethods",
    icon: "local_shipping",
    permission: "settings.view",
  },
  {
    href: PageUrls.WebsiteDashboard.Settings,
    titleKey: "sidebar.marketplaceSettings",
    icon: "seo_settings",
    permission: "settings.view",
  },
  {
    href: PageUrls.WebsiteDashboard.Base,
    titleKey: "sidebar.dashboard",
    icon: "dashboard",
    exact: true,
    permission: SIDEBAR_PERMISSIONS.dashboard,
  },
  { href: PageUrls.WebsiteDashboard.Reports, titleKey: "sidebar.reports", icon: "article", permission: "panel.reports.view" },
  {
    href: PageUrls.WebsiteDashboard.Admins,
    titleKey: "sidebar.admins",
    icon: "admin_panel_settings",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.admins,
  },
  {
    href: PageUrls.WebsiteDashboard.Roles,
    titleKey: "sidebar.roles",
    icon: "security",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.roles,
  },
];

const FEEDBACK_LINK: AdminLink = {
  href: PageUrls.WebsiteDashboard.Reviews, titleKey: "sidebar.feedback", badgeKey: "reviews", icon: "chat_bubble", permission: "panel.reviews.view",
};

const BLOG_LINKS: AdminLink[] = [
  {
    href: PageUrls.WebsiteDashboard.Blog,
    titleKey: "sidebar.posts",
    icon: "article",
    exact: true,
    permission: SIDEBAR_PERMISSIONS.blogPosts,
  },
  {
    href: PageUrls.WebsiteDashboard.BlogCategories,
    titleKey: "sidebar.categories",
    icon: "category",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.blogCategories,
  },
  {
    href: PageUrls.WebsiteDashboard.BlogTags,
    titleKey: "sidebar.tags",
    icon: "local_offer",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.blogTags,
  },
  {
    href: PageUrls.WebsiteDashboard.BlogAuthors,
    titleKey: "sidebar.authors",
    icon: "admin_panel_settings",
    exact: false,
    permission: SIDEBAR_PERMISSIONS.blogAuthors,
  },
  {
    href: PageUrls.WebsiteDashboard.BlogComments,
    titleKey: "sidebar.comments",
    icon: "chat_bubble",
    exact: false,
    badgeKey: "blog_comments",
    permission: SIDEBAR_PERMISSIONS.blogComments,
  },
];

const CATALOG_LINKS: AdminLink[] = [
  { href: PageUrls.WebsiteDashboard.CatalogRawProducts, titleKey: "sidebar.catalogRawProducts", icon: "checkroom", permission: SIDEBAR_PERMISSIONS.catalogProducts },
  { href: PageUrls.WebsiteDashboard.CatalogProducts, titleKey: "sidebar.catalogProducts", icon: "inventory_2", permission: SIDEBAR_PERMISSIONS.catalogProducts },
  { href: PageUrls.WebsiteDashboard.CatalogPrices, titleKey: "sidebar.catalogPrices", icon: "checkroom", permission: "catalog.variants.view" },
  { href: PageUrls.WebsiteDashboard.CatalogBulk, titleKey: "sidebar.catalogBulk", badgeKey: "stock", icon: "inventory_2", permission: "catalog.variants.view" },
  { href: PageUrls.WebsiteDashboard.EditorTools, titleKey: "sidebar.editorTools", icon: "draw", permission: "catalog.products.update" },
  { href: PageUrls.WebsiteDashboard.CatalogDiscounts, titleKey: "sidebar.catalogDiscounts", icon: "sell", permission: "catalog.products.update" },
  { href: PageUrls.WebsiteDashboard.Payments, titleKey: "sidebar.payments", icon: "sell", permission: "panel.payments.view" },
  { href: PageUrls.WebsiteDashboard.DiscountCodes, titleKey: "sidebar.discountCodes", icon: "sell", permission: "catalog.products.update" },
  { href: PageUrls.WebsiteDashboard.DesignPacks, titleKey: "sidebar.designPacks", icon: "draw", permission: "catalog.products.update" },
  { href: PageUrls.WebsiteDashboard.CatalogRestockDemand, titleKey: "sidebar.catalogRestockDemand", icon: "inventory_2", permission: "catalog.variants.view" },
  { href: PageUrls.WebsiteDashboard.CatalogProductPages, titleKey: "sidebar.catalogProductPages", icon: "inventory_2", permission: "catalog.products.view" },
  { href: PageUrls.WebsiteDashboard.CatalogDesigns, badgeKey: "designs", titleKey: "sidebar.catalogDesigns", icon: "palette", permission: SIDEBAR_PERMISSIONS.catalogDesigns },
];

const CATALOG_SETTINGS_LINKS: AdminLink[] = [
  { href: PageUrls.WebsiteDashboard.CatalogFilters, titleKey: "sidebar.catalogFilters", icon: "tune", permission: SIDEBAR_PERMISSIONS.catalogFilters },
  { href: PageUrls.WebsiteDashboard.CatalogTaxonomies, titleKey: "sidebar.catalogTaxonomies", icon: "local_offer", permission: SIDEBAR_PERMISSIONS.catalogTaxonomies },
  { href: PageUrls.WebsiteDashboard.CatalogCategories, titleKey: "sidebar.catalogCategories", icon: "category", permission: SIDEBAR_PERMISSIONS.catalogCategories },
];

const DESIGNER_LINKS: AdminLink[] = [
  { href: PageUrls.WebsiteDashboard.Designers, badgeKey: "designers", titleKey: "sidebar.designers", icon: "group", permission: SIDEBAR_PERMISSIONS.designers },
  { href: PageUrls.WebsiteDashboard.DesignerProductTypes, titleKey: "sidebar.designerProductTypes", icon: "tune", permission: SIDEBAR_PERMISSIONS.designerProductTypes },
  { href: PageUrls.WebsiteDashboard.DesignerProductReviews, badgeKey: "products", titleKey: "sidebar.designerProductReviews", icon: "rule", permission: SIDEBAR_PERMISSIONS.designerProductReviews },
];

const SETTLEMENT_LINK: AdminLink = {
  href: PageUrls.WebsiteDashboard.Settlements, titleKey: "sidebar.settlements", badgeKey: "settlements", icon: "sell", permission: "panel.settlements.view",
};

const CONTENT_LINKS: AdminLink[] = [
  { href: PageUrls.WebsiteDashboard.Pages + "content/", titleKey: "sidebar.siteContent", icon: "article", permission: "pages.view" },
  { href: PageUrls.WebsiteDashboard.Notifications, titleKey: "sidebar.notifications", icon: "chat_bubble",
    permission: [SIDEBAR_PERMISSIONS.notifications, "panel.settings.view", "panel.reviews.view", "panel.payments.view",
      "panel.orders.view", "panel.custom_orders.view", "panel.messages.view", "panel.settlements.view",
      "panel.designers.view", "panel.inventory.view", "panel.products.view", "panel.content.view"] },
  {
    href: PageUrls.WebsiteDashboard.ContactForms,
    titleKey: "sidebar.contactForms",
    icon: "contact_mail",
    badgeKey: "contact_form",
    permission: SIDEBAR_PERMISSIONS.contactForms,
  },
];

const SEO_ACCORDION_SUB_ITEMS: AdminLink[] = [
  {
    href: PageUrls.WebsiteDashboard.SEOData,
    titleKey: "sidebar.seoData",
    icon: "seo_search",
    permission: SIDEBAR_PERMISSIONS.seoData,
  },
  {
    href: PageUrls.WebsiteDashboard.SEOSettings,
    titleKey: "sidebar.settings",
    icon: "seo_settings",
    permission: SIDEBAR_PERMISSIONS.seoSettings,
  },
];

export function adminPanelNavigation(
  t: (key: string) => string,
  permissions: Parameters<typeof hasPermission>[0],
  badges: MenuBadgesData | null,
): PanelNavigation {
  const links = (items: AdminLink[]) => items
    .filter(item => hasPermission(permissions, item.permission))
    .map(({ href, titleKey, icon, exact, badgeKey }) => ({
      href, label: t(titleKey), icon, exact,
      badge: badgeKey ? badges?.[badgeKey] : undefined,
    }));

  const seo = links(SEO_ACCORDION_SUB_ITEMS);
  return {
    baseHref: PageUrls.WebsiteDashboard.Base,
    label: t("sidebar.dashboard"),
    external: { href: PageUrls.Website.Home, label: t("sidebar.openWebsite") },
    groups: [
      { label: t("sidebar.dashboard"), links: links(OVERVIEW_LINKS.filter(item => item.exact)) },
      { label: t("sidebar.orders"), links: links(ORDER_LINKS) },
      { label: t("sidebar.reviews"), links: links([
        FEEDBACK_LINK, ...BLOG_LINKS.filter(item => item.badgeKey), ...CATALOG_LINKS.filter(item => item.badgeKey === "designs"), ...DESIGNER_LINKS.filter(item => item.badgeKey === "products"),
      ]) },
      { label: t("sidebar.catalog"), links: links([
        ...CATALOG_LINKS.filter(item => item.badgeKey !== "designs"), ...CATALOG_SETTINGS_LINKS, ...DESIGNER_LINKS.filter(item => !item.badgeKey),
      ]) },
      { label: t("sidebar.users"), links: links([
        { href: "/grdl-pnl/users/", titleKey: "sidebar.users", icon: "people", permission: "panel.users.view" },
        ...DESIGNER_LINKS.filter(item => item.badgeKey === "designers"), SETTLEMENT_LINK,
      ]) },
      { label: t("sidebar.content"), links: links([CONTENT_LINKS[0], ...BLOG_LINKS.filter(item => !item.badgeKey)]) },
      { label: t("sidebar.messages"), links: links(CONTENT_LINKS.slice(1)) },
      { label: t("sidebar.marketplaceSettings"), links: links(OVERVIEW_LINKS.filter(item => !item.exact)) },
      {
        label: t("sidebar.seo"),
        accordion: seo.length ? { id: "panelSEO", icon: "seo_search", links: seo } : undefined,
        links: links([{
          href: PageUrls.WebsiteDashboard.SEORedirects,
          titleKey: "sidebar.redirects",
          icon: "seo_redirect",
          permission: SIDEBAR_PERMISSIONS.seoRedirects,
        }]),
      },
    ].map(group => ({ ...group, badge: group.links.reduce((sum, item) => sum + (item.badge ?? 0), 0) })),
  };
}
