import { getRequestConfig, setRequestLocale } from "next-intl/server";
import { routing } from "./routing";

const importMessages = async (locale, fileName) => {
  return {
    [fileName]: (await import(`../src/dictionaries/${locale}/${fileName}.json`))
      .default,
  };
};

export default getRequestConfig(async ({ requestLocale }) => {
  // Await the requestLocale function to get the current locale
  let locale = await requestLocale;

  // Ensure the locale is valid; otherwise, fall back to the default locale
  if (!locale || !routing.locales.includes(locale)) {
    locale = routing.defaultLocale;
  }

  return {
    locale, // Return the resolved locale
    messages: {
      ...(await importMessages(locale, "common")),
      ...(await importMessages(locale, "studio")),
      ...(await importMessages(locale, "designer")),
      ...(await importMessages(locale, "taxonomyPanel")),
      ...(locale === "fa" ? await importMessages(locale, "panel") : {}),
      ...(await importMessages(locale, "taxonomy")),
    },
  };
});
