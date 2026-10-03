import { PageUrls } from "@/lib/pages";

export type FooterNavLink = {
  id: string;
  labelKey: "home" | "about" | "products" | "blogs" | "terms" | "privacy";
  href: string;
};

export type FooterContactInfo = {
  email: string;
  emailHref: string;
  phone: string;
  phoneHref: string;
  address: string;
};

export type FooterSocialLink = {
  id: "instagram" | "facebook" | "linkedin" | "x";
  href: string;
  labelKey: "instagram" | "facebook" | "linkedin" | "x";
};

export type FooterBadge = {
  id: string;
  labelKey: "ssl" | "gdpr" | "iso" | "trusted";
};

/** Editable nav links shown in the main footer. */
export const FOOTER_NAV_LINKS: FooterNavLink[] = [
  { id: "home", labelKey: "home", href: PageUrls.Website.Home },
  { id: "about", labelKey: "about", href: PageUrls.Website.About },
  { id: "products", labelKey: "products", href: PageUrls.Website.Products },
  { id: "blogs", labelKey: "blogs", href: PageUrls.Website.BlogList },
  { id: "terms", labelKey: "terms", href: PageUrls.Website.Terms },
  { id: "privacy", labelKey: "privacy", href: PageUrls.Website.PrivacyPolicy },
];

/** Sample contact details — replace with real values when ready. */
export const FOOTER_CONTACT: FooterContactInfo = {
  email: "hello@gerdalo.com",
  emailHref: "mailto:hello@gerdalo.com",
  phone: "+31 20 123 4567",
  phoneHref: "tel:+31201234567",
  address: "Amsterdam, Netherlands",
};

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

/** Sample certifications / trust badges — replace with real marks later. */
export const FOOTER_BADGES: FooterBadge[] = [
  { id: "ssl", labelKey: "ssl" },
  { id: "gdpr", labelKey: "gdpr" },
  { id: "iso", labelKey: "iso" },
  { id: "trusted", labelKey: "trusted" },
];

export const FOOTER_LEGAL_LINKS: FooterNavLink[] = [
  { id: "privacy-legal", labelKey: "privacy", href: PageUrls.Website.PrivacyPolicy },
  { id: "terms-legal", labelKey: "terms", href: PageUrls.Website.Terms },
];
