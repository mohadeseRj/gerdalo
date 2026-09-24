/**
 * Public contact placeholders — replace with real values when ready.
 * Used by the Contact page and shared channel helpers.
 */
export const CONTACT_INFO = {
  brand: "Gerdalo",
  email: "hello@gerdalo.com",
  supportEmail: "support@gerdalo.com",
  phone: "+380 44 123 45 67",
  whatsapp: "+380441234567",
  telegram: "@gerdalo",
  instagram: "@gerdalo",
  bale: "@gerdalo",
  address: "Kyiv, Ukraine",
  addressCity: "Kyiv, Ukraine",
  emailHref: "mailto:hello@gerdalo.com",
  supportEmailHref: "mailto:support@gerdalo.com",
  phoneHref: "tel:+380441234567",
  /** Placeholder social links — replace with real accounts when ready. */
  whatsappHref: "https://wa.me/380441234567",
  telegramHref: "https://t.me/gerdalo",
  instagramHref: "https://www.instagram.com/gerdalo",
  baleHref: "https://ble.ir/gerdalo",
} as const;

export const CONTACT_SOCIAL_LINKS = [
  { id: "telegram", href: CONTACT_INFO.telegramHref, labelKey: "telegram" },
  { id: "whatsapp", href: CONTACT_INFO.whatsappHref, labelKey: "whatsapp" },
  { id: "instagram", href: CONTACT_INFO.instagramHref, labelKey: "instagram" },
  { id: "bale", href: CONTACT_INFO.baleHref, labelKey: "bale" },
] as const;
