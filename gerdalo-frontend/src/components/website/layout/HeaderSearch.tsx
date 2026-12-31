"use client";

import { FormEvent, RefObject, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { getPathname, Link, usePathname, useRouter } from "@/i18n/routing";
import { Box, CircularProgress, ClickAwayListener, Dialog, IconButton, InputBase, Typography } from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import CloseIcon from "@mui/icons-material/Close";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import CollectionsOutlinedIcon from "@mui/icons-material/CollectionsOutlined";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import { useLocale, useTranslations } from "next-intl";
import { BORDER, INK, MUTED, radii, softShadow, WHITE } from "@/components/website/GerdaloUI";
import apiClient from "@/lib/api-client";
import { productApiPath } from "@/lib/product-locale";
import { productImageUrl } from "@/lib/product-format";
import { latestListing, searchHighlight, searchTerm } from "@/lib/storefront";

const icons = {
  product: ShoppingBagOutlinedIcon,
  designer: PersonOutlineIcon,
  collection: CollectionsOutlinedIcon,
  article: ArticleOutlinedIcon,
};

type Suggestion = {
  title: string;
  type: keyof typeof icons;
  href: string;
  image: string | null;
  locale: string;
};

function Thumbnail({ item }: { item: Suggestion }) {
  const [failed, setFailed] = useState(false);
  const image = productImageUrl(item.image, process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api");
  const Icon = icons[item.type];
  return <Box sx={{ width: 36, height: 36, flexShrink: 0, borderRadius: radii.sm, overflow: "hidden",
    display: "grid", placeItems: "center", bgcolor: "var(--paper-100)", color: MUTED }}>
    {image && !failed ? <img alt="" src={image} onError={() => setFailed(true)}
      style={{ width: 36, height: 36, objectFit: "cover" }} /> : <Icon />}
  </Box>;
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
  const params = useSearchParams();
  const pathname = usePathname();
  const onProducts = pathname.replace(/\/$/, "") === "/products";
  const search = onProducts ? searchTerm(params.get("q") ?? "") : "";
  const [query, setQuery] = useState(search);
  const [typed, setTyped] = useState(false);
  const [composing, setComposing] = useState(false);
  const [results, setResults] = useState<Suggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [offline, setOffline] = useState(false);
  const term = searchTerm(query);
  const panelId = compact ? "mobile-suggestions" : "header-suggestions";
  const showPanel = open && Array.from(term).length >= 2 && !composing;
  const Back = locale === "fa" ? ArrowForwardIcon : ArrowBackIcon;

  function close() {
    setOpen(false);
    setActive(-1);
  }

  useEffect(() => {
    setQuery(search);
    setTyped(false);
    close();
  }, [search, pathname]);

  useEffect(() => {
    function connection() { setOffline(!navigator.onLine); }
    connection();
    window.addEventListener("online", connection);
    window.addEventListener("offline", connection);
    return () => {
      window.removeEventListener("online", connection);
      window.removeEventListener("offline", connection);
    };
  }, []);

  useEffect(() => {
    if (!compact) return;
    function back() { onCancel?.(); }
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, [compact, onCancel]);

  useEffect(() => {
    setActive(-1);
    setFailed(false);
    setLoading(false);
    if (!typed || Array.from(term).length < 2) {
      setResults([]);
      return;
    }
    if (composing || offline) return;
    const controller = new AbortController();
    const { signal } = controller;
    setLoading(true);
    const timer = window.setTimeout(() => {
      const endpoint = productApiPath("search-suggestions", locale, new URLSearchParams({ q: term }));
      latestListing(signal, () => apiClient<{ data: Suggestion[] }>(endpoint, {
        signal, publicRequest: true, disable401Redirect: true, cache: "no-store",
      }), response => setResults(response.data))
        .catch(() => {
          if (!signal.aborted && navigator.onLine) setFailed(true);
        })
        .finally(() => { if (!signal.aborted) setLoading(false); });
    }, 300);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [term, typed, composing, locale, offline]);

  useEffect(() => {
    if (showPanel && active >= 0) {
      document.getElementById(panelId + "-" + active)?.scrollIntoView({ block: "nearest" });
    }
  }, [active, showPanel, panelId]);

  function navigate(item?: Suggestion) {
    if (!term || composing) return;
    close();
    setTyped(false);
    const replace = compact && history.state?.mobileSearch;
    if (item) {
      const options = item.locale === locale ? undefined : { locale: item.locale };
      if (replace) router.replace(item.href, options);
      else router.push(item.href, options);
    } else if (onProducts && window.location.search) {
      const current = new URLSearchParams(window.location.search);
      current.set("q", term);
      current.set("type", "ready");
      current.delete("page");
      if (replace) window.history.replaceState(null, "", "?" + current);
      else window.history.pushState(null, "", "?" + current);
      window.scrollTo(0, 0);
    } else {
      const href = "/products?q=" + encodeURIComponent(term);
      if (replace) router.replace(href);
      else router.push(href);
    }
    onSubmitSearch?.();
  }

  function cancel() {
    close();
    if (compact && history.state?.mobileSearch) window.history.back();
    else onCancel?.();
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    navigate(showPanel ? results[active] : undefined);
  }

  const rows = failed ? [] : results;
  const content = <Box sx={{ position: "relative", width: "100%", maxWidth: compact ? "100%" : 380,
    ...(compact && { display: "flex", flexDirection: "column", height: "100dvh", p: 1.5 }) }}>
    <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
      {compact && <IconButton aria-label={t("searchBack")} onClick={cancel}><Back /></IconButton>}
      <Box component="form" action={getPathname({ locale, href: "/products" })} method="get" onSubmit={submit} role="search" sx={{
        display: "flex", alignItems: "center", flex: 1, minWidth: 0, height: 44, px: 1.25, gap: 0.75,
        bgcolor: WHITE, border: "1px solid " + BORDER, borderRadius: radii.pill,
        "&:focus-within": { borderColor: "var(--yellow-500)",
          boxShadow: "0 0 0 3px color-mix(in srgb, var(--yellow-500) 22%, transparent)" },
      }}>
        <SearchIcon aria-hidden sx={{ fontSize: 20, color: MUTED }} />
        <InputBase
          name="q"
          inputRef={inputRef}
          autoFocus={autoFocus}
          value={query}
          onChange={event => {
            setTyped(true);
            setQuery(Array.from(event.target.value).slice(0, 100).join(""));
            setOpen(true);
            setActive(-1);
          }}
          onFocus={() => { setOpen(true); setTyped(true); }}
          onClick={() => { setOpen(true); setTyped(true); }}
          placeholder={placeholder}
          inputProps={{
            role: "combobox", "aria-label": ariaLabel, "aria-autocomplete": "list",
            "aria-expanded": showPanel, "aria-controls": showPanel ? panelId : undefined,
            "aria-activedescendant": showPanel && active >= 0 ? panelId + "-" + active : undefined,
            enterKeyHint: "search", autoComplete: "off",
            onCompositionStart: () => setComposing(true),
            onCompositionEnd: () => setComposing(false),
          }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || composing || event.keyCode === 229) {
              if (event.key === "Enter") event.preventDefault();
              return;
            }
            if (event.key === "Escape") {
              event.preventDefault();
              cancel();
            } else if (event.key === "Tab") {
              if (!compact) close();
            } else if (term.length >= 2 && ["ArrowUp", "ArrowDown"].includes(event.key)) {
              event.preventDefault();
              setOpen(true);
              const count = rows.length + 1;
              setActive(index => event.key === "ArrowDown" ? (index + 1) % count : index <= 0 ? count - 1 : index - 1);
            }
          }}
          sx={{ flex: 1, minWidth: 0, fontSize: compact ? 16 : 14, fontWeight: 500, color: INK,
            "& input::placeholder": { color: MUTED, opacity: 1 } }}
        />
        {loading && <CircularProgress size={18} thickness={5} sx={{ color: MUTED }} />}
        {query && <IconButton aria-label={t("searchClear")} size="small" onMouseDown={event => event.preventDefault()}
          onClick={() => {
            setQuery("");
            setTyped(false);
            close();
            inputRef.current?.focus();
          }}><CloseIcon fontSize="small" /></IconButton>}
      </Box>
    </Box>
    {showPanel && <Box onScroll={() => { if (compact) inputRef.current?.blur(); }}
      sx={{ bgcolor: "var(--paper-0)", overflowY: "auto", py: 0.75,
        ...(compact ? { flex: 1, mt: 1 } : { position: "absolute", top: "calc(100% + 8px)", insetInline: 0,
          zIndex: 20, maxHeight: 340, border: "1px solid var(--line)", borderRadius: "var(--radius-lg)", boxShadow: softShadow }) }}>
      {(offline || failed || (!loading && !rows.length)) && <Typography role="status" sx={{ px: 2, py: 1.5, color: MUTED }}>
        {t(offline ? "searchOffline" : failed ? "searchError" : "searchNoResults")}
      </Typography>}
      <Box role="listbox" id={panelId} aria-label={ariaLabel} aria-busy={loading}>
        {[...rows, null].map((item, index) => {
          const [before, match, after] = item ? searchHighlight(item.title, term) : [t("searchAll"), "", ""];
          return <Box key={item?.href ?? "all"} component={Link} prefetch={false}
            href={item?.href ?? "/products?q=" + encodeURIComponent(term)} locale={item?.locale === locale ? undefined : item?.locale}
            role="option" id={panelId + "-" + index} aria-selected={index === active} tabIndex={-1}
            onMouseDown={event => event.preventDefault()}
            onClick={event => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              navigate(item ?? undefined);
            }}
            sx={{ display: "flex", alignItems: "center", gap: 1.5, px: 2, py: 1, minHeight: 44,
              textDecoration: "none", color: INK, borderTop: item ? undefined : "1px solid var(--line)",
              bgcolor: index === active ? "var(--paper-100)" : undefined,
              "&:hover": { bgcolor: "color-mix(in srgb, var(--yellow-500) 12%, transparent)" } }}>
            {item && <Thumbnail key={item.image} item={item} />}
            <Typography sx={{ flex: 1, fontSize: 14, fontWeight: item ? 500 : 700, overflowWrap: "anywhere" }}>
              {before}<strong>{match}</strong>{after}
            </Typography>
            {item && <Typography sx={{ fontSize: 12, color: MUTED, flexShrink: 0 }}>
              {t(({ product: "searchTypeProduct", designer: "searchTypeDesigner",
                collection: "searchTypeCollection", article: "searchTypeArticle" } as const)[item.type])}
            </Typography>}
          </Box>;
        })}
      </Box>
    </Box>}
  </Box>;

  return compact ? <Dialog open fullScreen onClose={cancel} aria-label={ariaLabel}
    slotProps={{ paper: { sx: { bgcolor: "var(--paper-0)" } } }}>{content}</Dialog>
    : <ClickAwayListener onClickAway={close}>{content}</ClickAwayListener>;
}
