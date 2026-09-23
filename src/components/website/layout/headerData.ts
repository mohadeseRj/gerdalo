import { PageUrls } from "@/lib/pages";

export type HeaderAuthState = "guest" | "buyer" | "designer";

/**
 * Temporary mock for header account states.
 * Change to "buyer" or "designer" to preview logged-in UIs until real roles exist.
 */
export const MOCK_HEADER_AUTH_STATE: HeaderAuthState = "guest";

export const MOCK_CART_COUNT = 2;

export const MOCK_HEADER_USER = {
  name: "کاربر گردالو",
  avatarUrl: null as string | null,
};

export type HeaderNavLink = {
  id: string;
  label: string;
  href: string;
};

export type HeaderMenuItem = {
  id: string;
  label: string;
  href: string;
};

export type HeaderMenuCategory = {
  id: string;
  title: string;
  items: HeaderMenuItem[];
};

export type HeaderMegaBanner = {
  title: string;
  ctaLabel: string;
  ctaHref: string;
  imageSrc?: string;
};

export type ProductsMenuData = {
  categories: HeaderMenuCategory[];
  viewAll: HeaderMenuItem;
  banner: HeaderMegaBanner;
};

export type LinksMenuData = {
  links: HeaderMenuItem[];
  viewAll: HeaderMenuItem;
  banner: HeaderMegaBanner;
};

export type AccountMenuItem = {
  id: string;
  label: string;
  href: string;
  danger?: boolean;
};

export const HEADER_MAIN_NAV: HeaderNavLink[] = [
  { id: "products", label: "محصولات", href: PageUrls.Website.Products },
  { id: "designers", label: "طراحان", href: PageUrls.Website.Designers },
  { id: "collections", label: "کالکشن‌ها", href: PageUrls.Website.Collections },
  { id: "blog", label: "بلاگ", href: PageUrls.Website.BlogList },
];

export const productsMenu: ProductsMenuData = {
  categories: [
    {
      id: "apparel",
      title: "پوشاک",
      items: [
        { id: "tshirt", label: "تیشرت", href: PageUrls.Website.ProductCategory("tshirt") },
        { id: "hoodie", label: "هودی", href: PageUrls.Website.ProductCategory("hoodie") },
        { id: "sweatshirt", label: "سویشرت", href: PageUrls.Website.ProductCategory("sweatshirt") },
        { id: "kids", label: "پوشاک کودک", href: PageUrls.Website.ProductCategory("kids") },
      ],
    },
    {
      id: "accessories",
      title: "اکسسوری",
      items: [
        { id: "bag", label: "کیف", href: PageUrls.Website.ProductCategory("bag") },
        { id: "hat", label: "کلاه", href: PageUrls.Website.ProductCategory("hat") },
        { id: "scarf", label: "شال", href: PageUrls.Website.ProductCategory("scarf") },
        {
          id: "misc-accessories",
          label: "اکسسوری‌های مختلف",
          href: PageUrls.Website.ProductCategory("accessories"),
        },
      ],
    },
    {
      id: "decor",
      title: "دکور و چاپ",
      items: [
        { id: "poster", label: "پوستر", href: PageUrls.Website.ProductCategory("poster") },
        { id: "canvas", label: "تابلو", href: PageUrls.Website.ProductCategory("canvas") },
        { id: "frame", label: "قاب", href: PageUrls.Website.ProductCategory("frame") },
        {
          id: "decorative",
          label: "محصولات دکوراتیو",
          href: PageUrls.Website.ProductCategory("decorative"),
        },
      ],
    },
    {
      id: "other",
      title: "محصولات دیگر",
      items: [
        { id: "mug", label: "ماگ", href: PageUrls.Website.ProductCategory("mug") },
        { id: "candle", label: "شمع", href: PageUrls.Website.ProductCategory("candle") },
        {
          id: "phone-case",
          label: "قاب موبایل",
          href: PageUrls.Website.ProductCategory("phone-case"),
        },
        { id: "sticker", label: "استیکر", href: PageUrls.Website.ProductCategory("sticker") },
      ],
    },
  ],
  viewAll: {
    id: "products-all",
    label: "مشاهده همه محصولات",
    href: PageUrls.Website.Products,
  },
  banner: {
    title: "محصول مورد علاقه‌ات را پیدا کن",
    ctaLabel: "مشاهده همه محصولات",
    ctaHref: PageUrls.Website.Products,
  },
};

export const designersMenu: LinksMenuData = {
  links: [
    {
      id: "popular-designers",
      label: "طراحان محبوب",
      href: `${PageUrls.Website.Designers}?sort=popular`,
    },
    {
      id: "newest-designers",
      label: "جدیدترین طراحان",
      href: `${PageUrls.Website.Designers}?sort=newest`,
    },
    {
      id: "designer-products",
      label: "محصولات طراحان",
      href: PageUrls.Website.Products,
    },
    {
      id: "designer-search",
      label: "جستجوی طراح",
      href: PageUrls.Website.DesignerSearch,
    },
  ],
  viewAll: {
    id: "designers-all",
    label: "مشاهده همه طراحان",
    href: PageUrls.Website.Designers,
  },
  banner: {
    title: "با طراحان خلاق آشنا شوید",
    ctaLabel: "مشاهده طراحان",
    ctaHref: PageUrls.Website.Designers,
  },
};

export const collectionsMenu: LinksMenuData = {
  links: [
    {
      id: "newest-collections",
      label: "جدیدترین کالکشن‌ها",
      href: `${PageUrls.Website.Collections}?sort=newest`,
    },
    {
      id: "popular-collections",
      label: "محبوب‌ترین‌ها",
      href: `${PageUrls.Website.Collections}?sort=popular`,
    },
    {
      id: "seasonal",
      label: "کالکشن‌های فصلی",
      href: `${PageUrls.Website.Collections}?type=seasonal`,
    },
    {
      id: "special",
      label: "کالکشن‌های ویژه",
      href: `${PageUrls.Website.Collections}?type=special`,
    },
    {
      id: "art",
      label: "کالکشن‌های هنری",
      href: `${PageUrls.Website.Collections}?type=art`,
    },
  ],
  viewAll: {
    id: "collections-all",
    label: "مشاهده همه کالکشن‌ها",
    href: PageUrls.Website.Collections,
  },
  banner: {
    title: "کالکشن‌های خاص را کشف کنید",
    ctaLabel: "مشاهده کالکشن‌ها",
    ctaHref: PageUrls.Website.Collections,
  },
};

export const buyerAccountMenu: AccountMenuItem[] = [
  { id: "account", label: "حساب من", href: PageUrls.Website.Account },
  { id: "orders", label: "سفارش‌های من", href: PageUrls.Website.Orders },
  { id: "wishlist", label: "علاقه‌مندی‌ها", href: PageUrls.Website.Wishlist },
  { id: "settings", label: "تنظیمات", href: PageUrls.Website.AccountSettings },
  { id: "logout", label: "خروج", href: "#logout", danger: true },
];

export const designerAccountMenu: AccountMenuItem[] = [
  { id: "dashboard", label: "داشبورد", href: PageUrls.Website.DesignerDashboard },
  { id: "products", label: "محصولات من", href: PageUrls.Website.DesignerProducts },
  { id: "orders", label: "سفارش‌ها", href: PageUrls.Website.DesignerOrders },
  { id: "earnings", label: "درآمد", href: PageUrls.Website.DesignerEarnings },
  { id: "settings", label: "تنظیمات فروشگاه", href: PageUrls.Website.DesignerSettings },
  { id: "logout", label: "خروج", href: "#logout", danger: true },
];

export type MegaMenuId = "products";
