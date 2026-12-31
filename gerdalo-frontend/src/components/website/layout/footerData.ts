import { PageUrls } from "@/lib/pages";

export type FooterNavLink = {
  id: string;
  labelKey:
    | "home"
    | "products"
    | "collections"
    | "designers"
    | "designerGuide"
    | "blogs"
    | "about"
    | "contact"
    | "privacy"
    | "terms"
    | "account";
  href: string;
};

export type FooterSocialLink = {
  id: "instagram" | "facebook" | "linkedin" | "x" | "bale" | "eitaa" | "rubika" | "telegram";
  href: string;
  labelKey: FooterSocialLink["id"];
};

export type FooterBadge = {
  id: "enamad" | "samandehi";
  labelKey: "enamad" | "samandehi";
  src: string;
  width: number;
  height: number;
};

/** Access column links. */
export const FOOTER_ACCESS_LINKS: FooterNavLink[] = [
  { id: "home", labelKey: "home", href: PageUrls.Website.Home },
  { id: "products", labelKey: "products", href: PageUrls.Website.Products },
  { id: "collections", labelKey: "collections", href: PageUrls.Website.Collections },
  { id: "designers", labelKey: "designers", href: PageUrls.Website.Designers },
  { id: "designerGuide", labelKey: "designerGuide", href: "/studio/become-designer/" },
  { id: "blogs", labelKey: "blogs", href: PageUrls.Website.BlogList },
];

/** Gerdalo column links. */
export const FOOTER_GERDALO_LINKS: FooterNavLink[] = [
  { id: "about", labelKey: "about", href: PageUrls.Website.About },
  { id: "contact", labelKey: "contact", href: PageUrls.Website.Contact },
  { id: "privacy", labelKey: "privacy", href: PageUrls.Website.PrivacyPolicy },
  { id: "terms", labelKey: "terms", href: PageUrls.Website.Terms },
];

/** Account column links. */
export const FOOTER_AUTH_LINKS: FooterNavLink[] = [
  { id: "account", labelKey: "account", href: PageUrls.Website.Account },
];

export type FooterColumn = {
  id: string;
  titleKey: "access" | "gerdalo" | "auth";
  links: FooterNavLink[];
};

export const FOOTER_COLUMNS: FooterColumn[] = [
  { id: "access", titleKey: "access", links: FOOTER_ACCESS_LINKS },
  { id: "gerdalo", titleKey: "gerdalo", links: FOOTER_GERDALO_LINKS },
  { id: "auth", titleKey: "auth", links: FOOTER_AUTH_LINKS },
];

/** Sample social profiles — replace hrefs with real accounts when ready. */
export const FOOTER_SOCIAL_LINKS: FooterSocialLink[] = [
  {
    id: "instagram",
    href: "https://www.instagram.com/gerdalo",
    labelKey: "instagram",
  },
  {
    id: "bale", href: "", labelKey: "bale",
  },
  { id: "eitaa", href: "", labelKey: "eitaa" },
  { id: "rubika", href: "", labelKey: "rubika" },
  { id: "telegram", href: "", labelKey: "telegram" },
  {
    id: "facebook",
    href: "https://www.facebook.com/gerdalo",
    labelKey: "facebook",
  },
  {
    id: "linkedin",
    href: "https://www.linkedin.com/company/gerdalo",
    labelKey: "linkedin",
  },
  {
    id: "x",
    href: "https://x.com/gerdalo",
    labelKey: "x",
  },
];

/** Trust seals — wire official Enamad / Samandehi links when credentials are ready. */
export const FOOTER_BADGES: FooterBadge[] = [
  {
    id: "enamad",
    labelKey: "enamad",
    src: "/images/trust/enamad.png",
    width: 50,
    height: 50,
  },
  {
    id: "samandehi",
    labelKey: "samandehi",
    src: "/images/trust/samandehi.png",
    width: 50,
    height: 50,
  },
];
