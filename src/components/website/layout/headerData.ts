import { PageUrls } from "@/lib/pages";

export type HeaderAuthState = "guest" | "buyer" | "designer" | "admin";

export type HeaderNavLink = {
  id: string;
  labelKey: "products" | "designers" | "collections" | "blog";
  href: string;
};

export type HeaderMenuItem = {
  id: string;
  labelKey: string;
  href: string;
};

export type HeaderMenuCategory = {
  id: string;
  titleKey: string;
  items: HeaderMenuItem[];
};

export type HeaderMegaBanner = {
  titleKey: string;
  ctaLabelKey: string;
  ctaHref: string;
  imageSrc?: string;
};

export type ProductsMenuData = {
  categories: HeaderMenuCategory[];
  viewAll: HeaderMenuItem;
};

export type LinksMenuData = {
  links: HeaderMenuItem[];
  viewAll: HeaderMenuItem;
  banner: HeaderMegaBanner;
};

export type AccountMenuItem = {
  id: string;
  labelKey: string;
  href: string;
  danger?: boolean;
};

export type HeaderMenuItemView = {
  id: string;
  label: string;
  href: string;
};

export type HeaderMenuCategoryView = {
  id: string;
  title: string;
  items: HeaderMenuItemView[];
};

export type AccountMenuItemView = {
  id: string;
  label: string;
  href: string;
  danger?: boolean;
};

export const HEADER_MAIN_NAV: HeaderNavLink[] = [
  { id: "products", labelKey: "products", href: PageUrls.Website.Products },
  { id: "designers", labelKey: "designers", href: PageUrls.Website.Designers },
  { id: "collections", labelKey: "collections", href: PageUrls.Website.Collections },
  { id: "blog", labelKey: "blog", href: PageUrls.Website.BlogList },
];

export const productsMenu: ProductsMenuData = {
  categories: [
    {
      id: "apparel",
      titleKey: "apparel",
      items: [
        { id: "tshirt", labelKey: "tshirt", href: PageUrls.Website.ProductCategory("tshirt") },
        { id: "hoodie", labelKey: "hoodie", href: PageUrls.Website.ProductCategory("hoodie") },
        { id: "sweatshirt", labelKey: "sweatshirt", href: PageUrls.Website.ProductCategory("sweatshirt") },
        { id: "kids", labelKey: "kids", href: PageUrls.Website.ProductCategory("kids") },
      ],
    },
    {
      id: "accessories",
      titleKey: "accessories",
      items: [
        { id: "bag", labelKey: "bag", href: PageUrls.Website.ProductCategory("bag") },
        { id: "hat", labelKey: "hat", href: PageUrls.Website.ProductCategory("hat") },
        { id: "scarf", labelKey: "scarf", href: PageUrls.Website.ProductCategory("scarf") },
        {
          id: "misc-accessories",
          labelKey: "miscAccessories",
          href: PageUrls.Website.ProductCategory("accessories"),
        },
      ],
    },
    {
      id: "decor",
      titleKey: "decor",
      items: [
        { id: "poster", labelKey: "poster", href: PageUrls.Website.ProductCategory("poster") },
        { id: "canvas", labelKey: "canvas", href: PageUrls.Website.ProductCategory("canvas") },
        { id: "frame", labelKey: "frame", href: PageUrls.Website.ProductCategory("frame") },
        {
          id: "decorative",
          labelKey: "decorative",
          href: PageUrls.Website.ProductCategory("decorative"),
        },
      ],
    },
    {
      id: "other",
      titleKey: "other",
      items: [
        { id: "mug", labelKey: "mug", href: PageUrls.Website.ProductCategory("mug") },
        { id: "candle", labelKey: "candle", href: PageUrls.Website.ProductCategory("candle") },
        {
          id: "phone-case",
          labelKey: "phoneCase",
          href: PageUrls.Website.ProductCategory("phone-case"),
        },
        { id: "sticker", labelKey: "sticker", href: PageUrls.Website.ProductCategory("sticker") },
      ],
    },
  ],
  viewAll: {
    id: "products-all",
    labelKey: "viewAll",
    href: PageUrls.Website.Products,
  },
};

export const designersMenu: LinksMenuData = {
  links: [
    {
      id: "popular-designers",
      labelKey: "popular",
      href: `${PageUrls.Website.Designers}?sort=popular`,
    },
    {
      id: "newest-designers",
      labelKey: "newest",
      href: `${PageUrls.Website.Designers}?sort=newest`,
    },
    {
      id: "designer-products",
      labelKey: "products",
      href: PageUrls.Website.Products,
    },
    {
      id: "designer-search",
      labelKey: "search",
      href: PageUrls.Website.DesignerSearch,
    },
  ],
  viewAll: {
    id: "designers-all",
    labelKey: "viewAll",
    href: PageUrls.Website.Designers,
  },
  banner: {
    titleKey: "bannerTitle",
    ctaLabelKey: "bannerCta",
    ctaHref: PageUrls.Website.Designers,
  },
};

export const collectionsMenu: LinksMenuData = {
  links: [
    {
      id: "newest-collections",
      labelKey: "newest",
      href: `${PageUrls.Website.Collections}?sort=newest`,
    },
    {
      id: "popular-collections",
      labelKey: "popular",
      href: `${PageUrls.Website.Collections}?sort=popular`,
    },
    {
      id: "seasonal",
      labelKey: "seasonal",
      href: `${PageUrls.Website.Collections}?type=seasonal`,
    },
    {
      id: "special",
      labelKey: "special",
      href: `${PageUrls.Website.Collections}?type=special`,
    },
    {
      id: "art",
      labelKey: "art",
      href: `${PageUrls.Website.Collections}?type=art`,
    },
  ],
  viewAll: {
    id: "collections-all",
    labelKey: "viewAll",
    href: PageUrls.Website.Collections,
  },
  banner: {
    titleKey: "bannerTitle",
    ctaLabelKey: "bannerCta",
    ctaHref: PageUrls.Website.Collections,
  },
};

export const buyerAccountMenu: AccountMenuItem[] = [
  { id: "account", labelKey: "account", href: PageUrls.Website.Account },
  { id: "orders", labelKey: "orders", href: PageUrls.Website.Orders },
  { id: "wishlist", labelKey: "wishlist", href: PageUrls.Website.Wishlist },
  { id: "settings", labelKey: "settings", href: PageUrls.Website.AccountSettings },
  { id: "logout", labelKey: "logout", href: "#logout", danger: true },
];

export const designerAccountMenu: AccountMenuItem[] = [
  { id: "dashboard", labelKey: "dashboard", href: PageUrls.Website.Studio },
  { id: "products", labelKey: "products", href: PageUrls.Website.StudioProducts },
  { id: "orders", labelKey: "orders", href: PageUrls.Website.StudioOrders },
  { id: "earnings", labelKey: "earnings", href: PageUrls.Website.StudioEarnings },
  { id: "settings", labelKey: "settings", href: PageUrls.Website.StudioSettings },
  { id: "logout", labelKey: "logout", href: "#logout", danger: true },
];

export const adminAccountMenu: AccountMenuItem[] = [
  { id: "panel", labelKey: "panel", href: PageUrls.WebsiteDashboard.Base },
  { id: "logout", labelKey: "logout", href: "#logout", danger: true },
];

export function resolveHeaderAuthState(
  isAuthenticated: boolean,
  userType: "customer" | "designer" | "admin" | undefined,
): HeaderAuthState {
  if (!isAuthenticated || !userType) return "guest";
  if (userType === "admin") return "admin";
  if (userType === "designer") return "designer";
  if (userType === "customer") return "buyer";
  return "guest";
}

export function getAccountMenuForAuthState(authState: HeaderAuthState): AccountMenuItem[] {
  switch (authState) {
    case "admin":
      return adminAccountMenu;
    case "designer":
      return designerAccountMenu;
    case "buyer":
      return buyerAccountMenu;
    default:
      return [];
  }
}

export function getAccountMenuTranslationKey(
  authState: Exclude<HeaderAuthState, "guest">,
): "buyerMenu" | "designerMenu" | "adminMenu" {
  if (authState === "admin") return "adminMenu";
  if (authState === "designer") return "designerMenu";
  return "buyerMenu";
}

export type MegaMenuId = "products";
