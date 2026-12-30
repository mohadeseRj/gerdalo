export function normalizeDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, digit => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10));
}

/** What a national ID field keeps: at most ten digits, typed in any digit set. */
export function nationalIdDigits(value: string) {
  return normalizeDigits(value).replace(/\D/g, "").slice(0, 10);
}

export function iranianIban(value: string) {
  const digits = normalizeDigits(value).replace(/\D/g, "").slice(0, 24);
  return digits ? "IR" + digits : "";
}

export function normalizeInput(value: string) {
  return normalizeDigits(value)
    .replaceAll("ي", "ی").replaceAll("ك", "ک").trim().replace(/\s+/gu, " ");
}

export function normalizeNumber(value: string) {
  return normalizeInput(value).replaceAll(" ", "").replaceAll("٫", ".");
}

export function formatMarketplaceDate(value: string, locale: string, time = false) {
  return new Intl.DateTimeFormat(locale, {
    timeZone: "Asia/Tehran",
    calendar: locale.startsWith("fa") ? "persian" : "gregory",
    dateStyle: "medium",
    ...(time && { timeStyle: "short" }),
  }).format(new Date(value));
}
