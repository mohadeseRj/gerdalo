import { createNavigation } from "next-intl/navigation";
import { defineRouting } from "next-intl/routing";

export const locales = ["fa", "en"];
export const localePrefix = "as-needed";
export const defaultLocale = "fa";

export const routing = defineRouting({
  locales,
  localePrefix,
  defaultLocale,
  localeDetection: false,
});

export const {
  Link,
  redirect,
  usePathname,
  useRouter,
  permanentRedirect,
  getPathname,
} = createNavigation(routing);
