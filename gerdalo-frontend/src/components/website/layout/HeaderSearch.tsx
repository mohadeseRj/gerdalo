"use client";

import React, { FormEvent, RefObject, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Link, usePathname, useRouter } from "@/i18n/routing";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import InputBase from "@mui/material/InputBase";
import Typography from "@mui/material/Typography";
import SearchIcon from "@mui/icons-material/Search";
import { useLocale, useTranslations } from "next-intl";
import { BORDER, INK, MUTED, radii, softShadow, WHITE } from "@/components/website/GerdaloUI";
import { PageUrls } from "@/lib/pages";

const DEBOUNCE_MS = 300;

type SearchItemType = "product" | "design" | "designer";

type SearchItem = {
  id: string;
  type: SearchItemType;
  title: { fa: string; en: string };
  href: string;
};

const MOCK_SEARCH_ITEMS: SearchItem[] = [
  {
    id: "p-tshirt",
    type: "product",
    title: { fa: "تی‌شرت کلاسیک", en: "Classic T-shirt" },
    href: PageUrls.Website.ProductCategory("tshirt"),
  },
  {
    id: "p-hoodie",
    type: "product",
    title: { fa: "هودی گرم", en: "Warm Hoodie" },
    href: PageUrls.Website.ProductCategory("hoodie"),
  },
  {
    id: "p-mug",
    type: "product",
    title: { fa: "ماگ سرامیکی", en: "Ceramic Mug" },
    href: PageUrls.Website.ProductCategory("mug"),
  },
  {
    id: "p-poster",
    type: "product",
    title: { fa: "پوستر دیواری", en: "Wall Poster" },
    href: PageUrls.Website.ProductCategory("poster"),
  },
  {
    id: "d-sunflower",
    type: "design",
    title: { fa: "مجموعه آفتابگردان", en: "Sunflower Collection" },
    href: PageUrls.Website.Collections,
  },
  {
    id: "d-celestial",
    type: "design",
    title: { fa: "رویای آسمانی", en: "Celestial Dreams" },
    href: PageUrls.Website.Collections,
  },
  {
    id: "d-retro",
    type: "design",
    title: { fa: "لبخند رترو", en: "Retro Smiley" },
    href: PageUrls.Website.Collections,
  },
  {
    id: "des-mina",
    type: "designer",
    title: { fa: "مینا رضایی", en: "Mina Rezaei" },
    href: PageUrls.Website.Designers,
  },
  {
    id: "des-aria",
    type: "designer",
    title: { fa: "آریا محمدی", en: "Aria Mohammadi" },
    href: PageUrls.Website.Designers,
  },
  {
    id: "des-sara",
    type: "designer",
    title: { fa: "سارا کریمی", en: "Sara Karimi" },
    href: PageUrls.Website.Designers,
  },
];

type SearchResult = {
  id: string;
  type: SearchItemType;
  title: string;
  href: string;
};

function searchMockItems(query: string, locale: string, signal: AbortSignal): Promise<SearchResult[]> {
  return new Promise((resolve, reject) => {
    const finish = () => {
      if (signal.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      const normalized = query.trim().toLowerCase();
      const lang = locale.startsWith("fa") ? "fa" : "en";
      const results = MOCK_SEARCH_ITEMS.filter((item) => {
        const title = item.title[lang].toLowerCase();
        const alt = item.title[lang === "fa" ? "en" : "fa"].toLowerCase();
        return title.includes(normalized) || alt.includes(normalized);
      }).map((item) => ({
        id: item.id,
        type: item.type,
        title: item.title[lang],
        href: item.href,
      }));
      resolve(results);
    };

    const timeoutId = window.setTimeout(finish, 40);

    const onAbort = () => {
      window.clearTimeout(timeoutId);
      reject(new DOMException("Aborted", "AbortError"));
    };

    if (signal.aborted) {
      onAbort();
      return;
    }
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

type HeaderSearchProps = {
  placeholder: string;
  ariaLabel: string;
  compact?: boolean;
  autoFocus?: boolean;
  onSubmitSearch?: () => void;
  onCancel?: () => void;
  inputRef?: RefObject<HTMLInputElement | null>;
};

export default function HeaderSearch({
  placeholder,
  ariaLabel,
  compact = false,
  autoFocus = false,
  onSubmitSearch,
  onCancel,
  inputRef: externalInputRef,
}: HeaderSearchProps) {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("common.website.header");
  const localInputRef = useRef<HTMLInputElement | null>(null);
  const inputRef = externalInputRef ?? localInputRef;
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Only the product search owns `q` in the address; other pages use the same name for their own box.
  const params = useSearchParams();
  const onProducts = usePathname().replace(/\/$/, '') === PageUrls.Website.Products.replace(/\/$/, '');
  const search = onProducts ? params.get('q') ?? '' : '';
  const [query, setQuery] = useState(search);
  // Suggestions answer what the visitor types here, not a term that arrived with the page.
  const [typed, setTyped] = useState(false);
  useEffect(() => { setQuery(search); setTyped(false); }, [search]);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }

    abortRef.current?.abort();
    abortRef.current = null;

    const trimmed = query.trim();
    if (!trimmed || !typed) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }

    debounceRef.current = setTimeout(() => {
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);

      searchMockItems(trimmed, locale, controller.signal)
        .then((next) => {
          if (controller.signal.aborted) return;
          setResults(next);
          setOpen(true);
        })
        .catch((error: unknown) => {
          const isAbort =
            (error instanceof DOMException && error.name === "AbortError") ||
            (typeof error === "object" &&
              error !== null &&
              "name" in error &&
              (error as { name?: string }).name === "AbortError");
          if (!isAbort) {
            setResults([]);
            setOpen(true);
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    }, DEBOUNCE_MS);

    return () => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [query, typed, locale]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    const href = trimmed
      ? `${PageUrls.Website.Products}?q=${encodeURIComponent(trimmed)}`
      : PageUrls.Website.Products;
    setOpen(false);
    if (window.location.pathname.replace(/\/$/, '').endsWith('/products') && trimmed && window.location.search) {
      const current = new URLSearchParams(window.location.search);
      current.set('q', trimmed);
      current.set('type', 'ready');
      current.delete('page');
      window.history.pushState(null, '', '?' + current);
    } else router.push(href);
    onSubmitSearch?.();
  };

  const handleResultClick = () => {
    setOpen(false);
    onSubmitSearch?.();
  };

  const typeLabel = (type: SearchItemType) => {
    if (type === "product") return t("searchTypeProduct");
    if (type === "design") return t("searchTypeDesign");
    return t("searchTypeDesigner");
  };

  const showPanel = open && query.trim().length > 0;

  return (
    <Box
      sx={{
        position: "relative",
        width: "100%",
        maxWidth: compact ? "100%" : 380,
      }}>
      <Box
        component="form"
        onSubmit={handleSubmit}
        role="search"
        sx={{
          display: "flex",
          alignItems: "center",
          width: "100%",
          height: compact ? 40 : 44,
          px: 1.25,
          gap: 0.75,
          bgcolor: WHITE,
          border: `1px solid ${BORDER}`,
          borderRadius: radii.pill,
          transition: "border-color 0.18s ease, box-shadow 0.18s ease",
          "&:focus-within": {
            borderColor: "var(--yellow-500)",
            boxShadow: "0 0 0 3px color-mix(in srgb, var(--yellow-500) 22%, transparent)",
          },
        }}>
        <SearchIcon
          aria-hidden
          sx={{
            fontSize: compact ? 18 : 20,
            color: MUTED,
            flexShrink: 0,
          }}
        />
        <InputBase
          inputRef={inputRef}
          autoFocus={autoFocus}
          value={query}
          onChange={(event) => { setTyped(true); setQuery(event.target.value); }}
          placeholder={placeholder}
          inputProps={{ "aria-label": ariaLabel, "aria-autocomplete": "list" }}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              setOpen(false);
              onCancel?.();
            }
          }}
          sx={{
            flex: 1,
            fontSize: compact ? 13.5 : 14,
            fontWeight: 500,
            color: INK,
            "& input::placeholder": {
              color: MUTED,
              opacity: 1,
            },
          }}
        />
        {loading && (
          <CircularProgress size={compact ? 16 : 18} thickness={5} sx={{ color: MUTED, flexShrink: 0 }} />
        )}
      </Box>

      {showPanel && (
        <Box
          role="listbox"
          sx={{
            position: "absolute",
            top: "calc(100% + 8px)",
            left: 0,
            right: 0,
            zIndex: 20,
            maxHeight: 320,
            overflowY: "auto",
            bgcolor: "var(--paper-0)",
            border: "1px solid var(--line)",
            borderRadius: "var(--radius-lg)",
            boxShadow: softShadow,
            py: 0.75,
          }}>
          {results.length === 0 && !loading ? (
            <Typography
              sx={{
                px: 2,
                py: 1.5,
                fontSize: 13.5,
                color: MUTED,
                fontWeight: 500,
              }}>
              {t("searchNoResults", { query: query.trim() })}
            </Typography>
          ) : (
            results.map((item) => (
              <Box
                key={item.id}
                component={Link}
                href={item.href}
                role="option"
                onClick={handleResultClick}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1.5,
                  px: 2,
                  py: 1.1,
                  textDecoration: "none",
                  color: INK,
                  transition: "background-color 0.15s ease",
                  "&:hover": {
                    bgcolor: "color-mix(in srgb, var(--yellow-500) 12%, transparent)",
                  },
                }}>
                <Typography sx={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
                  {item.title}
                </Typography>
                <Typography
                  component="span"
                  sx={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: "var(--ink-700)",
                    bgcolor: "var(--paper-100)",
                    border: "1px solid var(--line)",
                    borderRadius: radii.pill,
                    px: 1,
                    py: 0.25,
                    flexShrink: 0,
                  }}>
                  {typeLabel(item.type)}
                </Typography>
              </Box>
            ))
          )}
        </Box>
      )}
    </Box>
  );
}
