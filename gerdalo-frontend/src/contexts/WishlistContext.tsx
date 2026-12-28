"use client";

import { Alert, Snackbar } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useMarketplaceLogin } from "@/components/website/auth/useMarketplaceLogin";
import { useAuth } from "@/contexts/AuthContext";
import { savePendingAction, takePendingAction, type PendingAction } from "@/lib/pending-action";
import { favoriteService, restockService, type FavoriteIds, type FavoriteType } from "@/services/favoriteService";

/** Favorites and "notify me" requests of the signed-in shopper. */
type Wishlist = {
  loading: boolean;
  revision: number;
  isFavorite: (type: FavoriteType, id: number) => boolean;
  isWaiting: (variantId: number) => boolean;
  isSaving: (key: string) => boolean;
  toggle: (type: FavoriteType, id: number) => void;
  toggleRestock: (variantId: number, productId: number | null) => void;
};

type State = { owner: number; favorites: FavoriteIds; waiting: number[] };

export const favoriteKey = (type: FavoriteType, id: number) => `favorite:${type}:${id}`;
export const restockKey = (variantId: number) => `restock:${variantId}`;

const WishlistContext = createContext<Wishlist | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const locale = useLocale();
  const t = useTranslations("common.accountWishlist");
  const openLogin = useMarketplaceLogin();
  const owner = !loading && user?.type !== "admin" ? user?.id : undefined;
  const [state, setState] = useState<State>();
  const [failedOwner, setFailedOwner] = useState<number>();
  const [notice, setNotice] = useState<{ owner: number; message: "loadError" | "saveError" | "restockError" }>();
  const [retry, setRetry] = useState(0);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const pending = useRef(new Set<string>());
  const current = state && state.owner === owner ? state : undefined;
  const isLoading = loading || (!!owner && !current && failedOwner !== owner);

  useEffect(() => {
    setState(undefined);
    setFailedOwner(undefined);
    setNotice(undefined);
    if (!owner) return;
    const abort = new AbortController();
    Promise.all([favoriteService.ids(locale, abort.signal), restockService.list(locale, abort.signal)])
      .then(([favorites, waiting]) => {
        if (abort.signal.aborted) return;
        const loaded = { owner, favorites: favorites.data, waiting: waiting.data.map((item) => item.variant_id) };
        setState(loaded);
        const action = takePendingAction(window.sessionStorage);
        if (action) void perform(owner, action, true);
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          setFailedOwner(owner);
          setNotice({ owner, message: "loadError" });
        }
      });
    return () => abort.abort();
    // perform only uses state setters and the current locale.
  }, [owner, locale, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  async function perform(account: number, action: PendingAction, enabled: boolean) {
    const key = action.kind === "favorite" ? favoriteKey(action.type, action.id) : restockKey(action.variantId);
    if (pending.current.has(key)) return;
    pending.current.add(key);
    setSaving(new Set(pending.current));
    try {
      if (action.kind === "favorite") await favoriteService.save(locale, action.type, action.id, enabled);
      else await restockService.save(locale, action.variantId, action.productId, enabled);
      setState((previous) => {
        if (previous?.owner !== account) return previous;
        const change = (ids: number[], id: number) => (enabled ? [...new Set([...ids, id])] : ids.filter((item) => item !== id));
        return action.kind === "favorite"
          ? { ...previous, favorites: { ...previous.favorites, [action.type]: change(previous.favorites[action.type], action.id) } }
          : { ...previous, waiting: change(previous.waiting, action.variantId) };
      });
      setRevision((value) => value + 1);
    } catch {
      setNotice({ owner: account, message: action.kind === "favorite" ? "saveError" : "restockError" });
    } finally {
      pending.current.delete(key);
      setSaving(new Set(pending.current));
    }
  }

  function request(action: PendingAction) {
    if (loading) return;
    if (!user) {
      savePendingAction(window.sessionStorage, action);
      // The product list restores this position when the shopper comes back.
      window.sessionStorage.setItem("listing:" + window.location.href, String(window.scrollY));
      openLogin();
      return;
    }
    if (!owner || isLoading) return;
    if (!current) {
      setRetry((value) => value + 1);
      return;
    }
    const selected = action.kind === "favorite"
      ? current.favorites[action.type].includes(action.id)
      : current.waiting.includes(action.variantId);
    void perform(owner, action, !selected);
  }

  return (
    <WishlistContext.Provider value={{
      loading: isLoading,
      revision,
      isFavorite: (type, id) => current?.favorites[type].includes(id) ?? false,
      isWaiting: (variantId) => current?.waiting.includes(variantId) ?? false,
      isSaving: (key) => saving.has(key),
      toggle: (type, id) => request({ kind: "favorite", type, id }),
      toggleRestock: (variantId, productId) => request({ kind: "restock", variantId, productId }),
    }}>
      {children}
      {notice && notice.owner === owner && (
        <Snackbar open autoHideDuration={5000} onClose={() => setNotice(undefined)}>
          <Alert severity="error" onClose={() => setNotice(undefined)}>{t(notice.message)}</Alert>
        </Snackbar>
      )}
    </WishlistContext.Provider>
  );
}

export function useWishlist() {
  const wishlist = useContext(WishlistContext);
  if (!wishlist) throw new Error("WishlistProvider is missing");
  return wishlist;
}
