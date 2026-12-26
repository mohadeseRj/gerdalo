export function normalizeDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, digit => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10));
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
