"use client";

import { localizedProductPath, productApiPath } from '@/lib/product-locale';
import { localizedTaxonomyPath } from '@/lib/taxonomy-locale';
import apiClient from '@/lib/api-client';
import React, { useEffect, useRef, useState, useTransition } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";
import { BORDER, INK, MUTED, radii, softShadow, WHITE } from "@/components/website/GerdaloUI";

type LanguageSwitcherProps = {
  activeLocales: string[];
};

const localeFontFamily = (code: string) =>
  code === "fa"
    ? "var(--font-vazirmatn), 'Vazirmatn', sans-serif"
    : "var(--font-quicksand), 'Quicksand', sans-serif";

const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ activeLocales }) => {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const t = useTranslations("common.website.header");
  const label = t("language");

  useEffect(() => {
    if (!open) return;

    const onDocClick = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const selectLocale = (nextLocale: string) => {
    setOpen(false);
    if (nextLocale === locale) return;
    startTransition(async () => {
      if (/^\/blog\/[^/]+\/?$/.test(pathname)) {
        router.replace("/blog", { locale: nextLocale });
        return;
      }
      const taxonomyPaths = document.querySelector<HTMLMetaElement>('meta[name=catalog-taxonomy-paths]')?.content;
      if (taxonomyPaths) {
        router.replace(localizedTaxonomyPath(taxonomyPaths, nextLocale), { locale: nextLocale });
        return;
      }
      const designerSlugs = document.querySelector<HTMLMetaElement>('meta[name=designer-profile-slugs]')?.content;
      if (designerSlugs && /^\/designers\/[^/]+\/?$/.test(pathname)) {
        const slug = (JSON.parse(designerSlugs) as Record<string, string>)[nextLocale];
        router.replace(slug ? `/designers/${encodeURIComponent(slug)}` : "/", { locale: nextLocale });
        return;
      }
      if (/^\/products\/all\/?$/.test(pathname)) {
        const query = Object.fromEntries(new URLSearchParams(window.location.search));
        router.replace({ pathname, query }, { locale: nextLocale });
        return;
      }
      // A raw model has one address in every language it is published in.
      const raw = document.querySelector<HTMLMetaElement>('meta[name=catalog-raw-locales]')?.content.split(',');
      if (raw?.includes(nextLocale)) {
        router.replace({ pathname, query: Object.fromEntries(new URLSearchParams(window.location.search)) }, { locale: nextLocale });
        return;
      }
      const id = document.querySelector<HTMLMetaElement>('meta[name=catalog-product-id]')?.content;
      const available = document.querySelector<HTMLMetaElement>('meta[name=catalog-product-locales]')?.content.split(',');
      let slug: string | null = null;
      if (id && available?.includes(nextLocale)) {
        const result = await apiClient<{slug: string}>(productApiPath(`products/${id}/localized-slug`, nextLocale), {
          disable401Redirect: true,
        }).catch(() => null);
        slug = result?.slug ?? null;
      }
      router.replace(localizedProductPath(pathname, slug), { locale: nextLocale });
    });
  };

  if (!activeLocales.length || (activeLocales.length === 1 && activeLocales[0] === locale)) return null;

  const menuId = "header-language-menu";

  return (
    <Box ref={rootRef} data-ui="classic" sx={{ position: "relative" }}>
      <Box
        component="button"
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        disabled={isPending}
        onClick={() => setOpen((value) => !value)}
        sx={{
          display: "inline-flex",
          alignItems: "center",
          gap: 0.25,
          height: 40,
          px: 1,
          borderRadius: radii.md,
          border: "1px solid transparent",
          bgcolor: "transparent",
          color: INK,
          cursor: "pointer",
          fontFamily: localeFontFamily(locale),
          fontSize: 13,
          fontWeight: 800,
          letterSpacing: 0.2,
          "&:hover": {
            bgcolor: "var(--paper-100)",
            borderColor: BORDER,
          },
          "&:disabled": { opacity: 0.6, cursor: "default" },
        }}>
        {t(`languageShort.${locale}`)}
        <ExpandMoreIcon
          sx={{
            fontSize: 18,
            color: MUTED,
            transition: "transform 0.18s ease",
            transform: open ? "rotate(180deg)" : "none",
          }}
        />
      </Box>

      <Box
        id={menuId}
        role="menu"
        aria-label={label}
        sx={{
          position: "absolute",
          top: "calc(100% + 10px)",
          insetInlineEnd: 0,
          minWidth: 80,
          bgcolor: WHITE,
          border: `1px solid ${BORDER}`,
          borderRadius: radii.md,
          boxShadow: softShadow,
          p: 0.5,
          opacity: open ? 1 : 0,
          visibility: open ? "visible" : "hidden",
          pointerEvents: open ? "auto" : "none",
          transform: open ? "translateY(0)" : "translateY(6px)",
          transition: "opacity 0.18s ease, visibility 0.18s ease, transform 0.18s ease",
          zIndex: 1300,
        }}>
        <Stack spacing={0.25}>
          {activeLocales.map((code) => {
            const selected = code === locale;
            return (
              <Box
                key={code}
                component="button"
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                onClick={() => selectLocale(code)}
                sx={{
                  display: "block",
                  width: "100%",
                  textAlign: "center",
                  border: "none",
                  borderRadius: radii.sm,
                  background: selected ? "color-mix(in srgb, var(--yellow-500) 22%, transparent)" : "none",
                  px: 1.25,
                  py: 0.75,
                  color: INK,
                  fontSize: 13,
                  fontWeight: selected ? 800 : 600,
                  fontFamily: localeFontFamily(code),
                  whiteSpace: "nowrap",
                  cursor: "pointer",
                  "&:hover": {
                    bgcolor: selected
                      ? "color-mix(in srgb, var(--yellow-500) 32%, transparent)"
                      : "var(--paper-100)",
                  },
                }}>
                {t(`languages.${code}`)}
              </Box>
            );
          })}
        </Stack>
      </Box>
    </Box>
  );
};

export default LanguageSwitcher;
