import { PageUrls } from "@/lib/pages";
import { hasPermission, SIDEBAR_PERMISSIONS } from "@/lib/permissions";
import type { MenuBadgesData } from "@/services/websiteMenuBadgesService";
import type { PanelLink, PanelNavigation } from "@/components/panel/PanelSidebar";

type AdminLink = Omit<PanelLink, "label" | "badge"> & {
  titleKey: string;
  badgeKey?: keyof MenuBadgesData;
  permission?: string;
};

const OVERVIEW_LINKS: AdminLink[] = [
  {
    href: PageUrls.WebsiteDashboard.Base,
    titleKey: "sidebar.dashboard",
    icon: "dashboard",
    exact: true,
    permission: SIDEBAR_PERMISSIONS.dashboard,
  },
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
  { href: PageUrls.WebsiteDashboard.CatalogDesigns, titleKey: "sidebar.catalogDesigns", icon: "palette", permission: SIDEBAR_PERMISSIONS.catalogDesigns },
  { href: PageUrls.WebsiteDashboard.CatalogProducts, titleKey: "sidebar.catalogProducts", icon: "inventory_2", permission: SIDEBAR_PERMISSIONS.catalogProducts },
];

const CATALOG_SETTINGS_LINKS: AdminLink[] = [
  { href: PageUrls.WebsiteDashboard.CatalogFilters, titleKey: "sidebar.catalogFilters", icon: "tune", permission: SIDEBAR_PERMISSIONS.catalogFilters },
  { href: PageUrls.WebsiteDashboard.CatalogTaxonomies, titleKey: "sidebar.catalogTaxonomies", icon: "local_offer", permission: SIDEBAR_PERMISSIONS.catalogTaxonomies },
  { href: PageUrls.WebsiteDashboard.CatalogCategories, titleKey: "sidebar.catalogCategories", icon: "category", permission: SIDEBAR_PERMISSIONS.catalogCategories },
  { href: PageUrls.WebsiteDashboard.CatalogLanguages, titleKey: "sidebar.catalogLanguages", icon: "language", permission: SIDEBAR_PERMISSIONS.catalogLanguages },
];

const DESIGNER_LINKS: AdminLink[] = [
  { href: PageUrls.WebsiteDashboard.Designers, titleKey: "sidebar.designers", icon: "group", permission: SIDEBAR_PERMISSIONS.designers },
  { href: PageUrls.WebsiteDashboard.DesignerProductTypes, titleKey: "sidebar.designerProductTypes", icon: "tune", permission: SIDEBAR_PERMISSIONS.designerProductTypes },
  { href: PageUrls.WebsiteDashboard.DesignerProductReviews, titleKey: "sidebar.designerProductReviews", icon: "rule", permission: SIDEBAR_PERMISSIONS.designerProductReviews },
];

const CONTENT_LINKS: AdminLink[] = [
  { href: PageUrls.WebsiteDashboard.Notifications, titleKey: "sidebar.notifications", icon: "chat_bubble", permission: SIDEBAR_PERMISSIONS.notifications },
  { href: PageUrls.WebsiteDashboard.HomepageSettings, titleKey: "homepageSettings.title", icon: "article", permission: SIDEBAR_PERMISSIONS.homepageSettings },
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
      { label: t("sidebar.overview"), links: links(OVERVIEW_LINKS) },
      { label: t("sidebar.blog"), links: links(BLOG_LINKS) },
      { label: t("sidebar.catalog"), links: links(CATALOG_LINKS) },
      { label: t("sidebar.catalogSettings"), links: links(CATALOG_SETTINGS_LINKS) },
      { label: t("sidebar.designers"), links: links(DESIGNER_LINKS) },
      { label: t("sidebar.content"), links: links(CONTENT_LINKS) },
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
    ],
  };
}
