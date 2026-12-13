"use client";

import { Alert, Snackbar } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { wishlistService } from "@/services/wishlistService";

type Wishlist = {
  ids: ReadonlySet<number> | undefined;
  loading: boolean;
  revision: number;
  isSaving: (id: number) => boolean;
  toggle: (id: number) => void;
};

const WishlistContext = createContext<Wishlist | null>(null);

export function WishlistProvider({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const locale = useLocale();
  const t = useTranslations("common.accountWishlist");
  const owner = !loading && user?.type !== "admin" ? user?.id : undefined;
  const [favorites, setFavorites] = useState<{ owner: number; ids: Set<number> }>();
  const [failedOwner, setFailedOwner] = useState<number>();
  const [notice, setNotice] = useState<{ owner: number; message: "loadError" | "saveError" }>();
  const [retry, setRetry] = useState(0);
  const [revision, setRevision] = useState(0);
  const [saving, setSaving] = useState<Set<string>>(() => new Set());
  const pending = useRef(new Set<string>());
  const ids = favorites?.owner === owner ? favorites?.ids : undefined;
  const isLoading = loading || !!owner && !ids && failedOwner !== owner;

  useEffect(() => {
    setFavorites(undefined);
    setFailedOwner(undefined);
    setNotice(undefined);
    if (!owner) return;
    const abort = new AbortController();
    wishlistService.ids(locale, abort.signal).then(({ data }) => {
      if (!abort.signal.aborted) setFavorites({ owner, ids: new Set(data) });
    }).catch(() => {
      if (!abort.signal.aborted) {
        setFailedOwner(owner);
        setNotice({ owner, message: "loadError" });
      }
    });
    return () => abort.abort();
  }, [owner, locale, retry]);

  async function toggle(id: number) {
    if (!owner || isLoading) return;
    if (!ids) {
      setRetry((previous) => previous + 1);
      return;
    }

    const key = `${owner}:${id}`;
    if (pending.current.has(key)) return;
    pending.current.add(key);
    setSaving(new Set(pending.current));
    const favorite = !ids.has(id);

    try {
      await wishlistService.save(locale, id, favorite);
      setFavorites((previous) => {
        if (previous?.owner !== owner) return previous;
        const updated = new Set(previous.ids);
        if (favorite) updated.add(id);
        else updated.delete(id);
        return { owner, ids: updated };
      });
      setRevision((previous) => previous + 1);
    } catch {
      setNotice({ owner, message: "saveError" });
    } finally {
      pending.current.delete(key);
      setSaving(new Set(pending.current));
    }
  }

  return (
    <WishlistContext.Provider value={{ ids, loading: isLoading, revision, isSaving: (id) => saving.has(`${owner}:${id}`), toggle }}>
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
