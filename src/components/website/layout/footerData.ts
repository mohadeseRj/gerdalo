import { PageUrls } from "@/lib/pages";
import { DESIGNER_SIGN_IN_PATH } from "@/lib/redirects";

export type FooterNavLink = {
  id: string;
  labelKey:
    | "home"
    | "products"
    | "collections"
    | "designers"
    | "blogs"
    | "about"
    | "contact"
    | "privacy"
    | "terms"
    | "buyers"
    | "designersAuth";
  href: string;
};

export type FooterSocialLink = {
  id: "instagram" | "facebook" | "linkedin" | "x";
  href: string;
  labelKey: "instagram" | "facebook" | "linkedin" | "x";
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
  { id: "blogs", labelKey: "blogs", href: PageUrls.Website.BlogList },
];

/** Gerdalo column links. */
export const FOOTER_GERDALO_LINKS: FooterNavLink[] = [
  { id: "about", labelKey: "about", href: PageUrls.Website.About },
  { id: "contact", labelKey: "contact", href: PageUrls.Website.Contact },
  { id: "privacy", labelKey: "privacy", href: PageUrls.Website.PrivacyPolicy },
  { id: "terms", labelKey: "terms", href: PageUrls.Website.Terms },
];

/** Sign-in / register column links. */
export const FOOTER_AUTH_LINKS: FooterNavLink[] = [
  { id: "buyers", labelKey: "buyers", href: PageUrls.Authentication.SignIn },
  { id: "designersAuth", labelKey: "designersAuth", href: DESIGNER_SIGN_IN_PATH },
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
