"use client";

import FavoriteIcon from "@mui/icons-material/Favorite";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import IconButton from "@mui/material/IconButton";
import type { SxProps, Theme } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import { useSyncExternalStore } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { favoriteKey, useWishlist } from "@/contexts/WishlistContext";
import type { FavoriteType } from "@/services/favoriteService";

const subscribe = () => () => {};

export default function ProductFavoriteButton({ product, type = "ready", onToggle, sx }: {
  product: { id: number; name: string };
  type?: FavoriteType;
  onToggle?: (removing: boolean) => void;
  sx?: SxProps<Theme>;
}) {
  const t = useTranslations("common.accountWishlist");

  const { user } = useAuth();
  const { isFavorite, loading, isSaving, toggle } = useWishlist();
  // A card can hydrate after sign-in has already resolved; its first render must still match the server's.
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  if (hydrated && user?.type === "admin") return null;

  const selected = hydrated && isFavorite(type, product.id);
  return (
    <IconButton
      type="button"
      size="small"
      disabled={!hydrated || loading}
      loading={hydrated && isSaving(favoriteKey(type, product.id))}
      aria-pressed={selected}
      aria-label={t(selected ? "removeProduct" : "addProduct", { name: product.name })}
      onClick={() => {
        toggle(type, product.id);
        onToggle?.(selected);
      }}
      sx={[
        { minHeight: 36, minWidth: 36, color: selected ? "error.main" : "text.primary", bgcolor: "background.paper",
          "&:hover": { bgcolor: "background.default" }, "&.Mui-focusVisible": { outline: "2px solid currentColor" } },
        ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
      ]}>
      {selected ? <FavoriteIcon fontSize="small" /> : <FavoriteBorderIcon fontSize="small" />}
    </IconButton>
  );
}
