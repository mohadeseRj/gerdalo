"use client";

import FavoriteIcon from "@mui/icons-material/Favorite";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import IconButton from "@mui/material/IconButton";
import type { SxProps, Theme } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useWishlist } from "@/contexts/WishlistContext";
import { usePathname } from "@/i18n/routing";

export default function ProductFavoriteButton({ product, sx }: { product: { id: number; name: string }; sx?: SxProps<Theme> }) {
  const t = useTranslations("common.accountWishlist");
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuth();
  const { openAuthModal } = useAuthModal();
  const { ids, loading, isSaving, toggle } = useWishlist();
  if (user?.type === "admin") return null;

  const selected = ids?.has(product.id) ?? false;
  return (
    <IconButton
      type="button"
      size="small"
      disabled={loading}
      loading={isSaving(product.id)}
      aria-pressed={selected}
      aria-label={t(selected ? "removeProduct" : "addProduct", { name: product.name })}
      onClick={() => {
        if (isAuthenticated) toggle(product.id);
        else openAuthModal({ redirect: pathname + window.location.search });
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
