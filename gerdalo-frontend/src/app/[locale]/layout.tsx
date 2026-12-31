import ConnectionNotice from "@/components/common/ConnectionNotice";
import "@/styles/design-tokens.css";
import "../../../styles/vendor-libs.css";
import "../../../styles/globals.css";
import "../../../styles/rich-text.css";
import "../../../styles/website-dashboard.scss";

// globals dark Mode CSS
import "../../../styles/dark.css";
// globals RTL Mode CSS
import "../../../styles/rtl.css";

import { type ReactNode } from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { cookies } from "next/headers";
import { THEME_KEY, themeMigrationScript } from "@/lib/theme-cookie";
import { AuthProvider } from "@/contexts/AuthContext";

import { fetchSiteSettings } from "@/lib/site-settings-server";
import { resolveFaviconSrc } from "@/lib/branding";
import { vazirmatn, quicksand, lora } from "@/lib/fonts";
import MuiRtlCacheProvider from "@/providers/MuiRtlCacheProvider";
import RootThemeProvider from "@/providers/RootThemeProvider";

const nativeCarouselStyles = `
  .swiper:not(.swiper-initialized) {
    overflow-x: auto !important;
    scroll-snap-type: x proximity;
    touch-action: auto;
  }
  .swiper:not(.swiper-initialized) .swiper-slide { scroll-snap-align: start; }
`;

function resolveDirection(locale: string): "rtl" | "ltr" {
  return locale === "fa" ? "rtl" : "ltr";
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "common.app" });
  const settings = await fetchSiteSettings(locale);
  const sitename = settings?.sitename?.trim() || t("siteNameFallback");
  const description = settings?.site_description?.trim() || undefined;
  const indexable = settings?.default_indexable !== false;

  return {
    title: {
      default: sitename,
      template: `%s | ${sitename}`,
    },
    description,
    icons: {
      icon: resolveFaviconSrc(settings?.favicon?.url),
    },
    openGraph: {
      type: "website",
      locale: locale === "fa" ? "fa_IR" : "en_US",
      title: sitename,
      description,
    },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: false },
  };
}

interface RootLayoutProps {
  children: ReactNode;
  params: Promise<{
    locale: string;
  }>;
}

export default async function RootLayout(props: RootLayoutProps) {
  const { children } = props;
  const params = await props.params;
  const { locale } = params;
  const messages = await getMessages();
  const fontVars = `${vazirmatn.variable} ${quicksand.variable} ${lora.variable}`;
  const direction = resolveDirection(locale);
  const isDark = (await cookies()).get(THEME_KEY)?.value === "dark";

  return (
    <html
      lang={locale}
      dir={direction}
      className={isDark ? `${fontVars} dark-theme` : fontVars}
      data-theme={isDark ? "dark" : "light"}
      style={{ colorScheme: isDark ? "dark" : "light" }}
      suppressHydrationWarning
    >
      <head>
        <noscript><style>{nativeCarouselStyles}</style></noscript>
        <script dangerouslySetInnerHTML={{ __html: themeMigrationScript }} />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0"
        />
      </head>
      <body className={locale === "fa" ? vazirmatn.className : quicksand.className}>
        <NextIntlClientProvider locale={locale} messages={messages}>
          <MuiRtlCacheProvider direction={direction}>
            <AuthProvider>
              <RootThemeProvider direction={direction} initialDark={isDark}>
                <ConnectionNotice />
                {children}
              </RootThemeProvider>
            </AuthProvider>
          </MuiRtlCacheProvider>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
