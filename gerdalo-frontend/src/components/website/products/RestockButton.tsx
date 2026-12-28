"use client";

import NotificationsActiveOutlinedIcon from "@mui/icons-material/NotificationsActiveOutlined";
import NotificationsNoneOutlinedIcon from "@mui/icons-material/NotificationsNoneOutlined";
import { Button, type ButtonProps } from "@mui/material";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { restockKey, useWishlist } from "@/contexts/WishlistContext";

/** "Notify me" for one combination; choosing it again cancels the request. */
export default function RestockButton({ variantId, productId, ...props }: { variantId: number; productId: number | null } & ButtonProps) {
  const t = useTranslations("common.productDetail");
  const { user } = useAuth();
  const { isWaiting, isSaving, toggleRestock, loading } = useWishlist();
  if (user?.type === "admin") return null;
  const waiting = isWaiting(variantId);
  return (
    <Button type="button" variant={waiting ? "outlined" : "contained"} aria-pressed={waiting}
      disabled={loading} loading={isSaving(restockKey(variantId))}
      startIcon={waiting ? <NotificationsActiveOutlinedIcon /> : <NotificationsNoneOutlinedIcon />}
      onClick={() => toggleRestock(variantId, productId)} {...props}>
      {t(waiting ? "notifying" : "notify")}
    </Button>
  );
}
