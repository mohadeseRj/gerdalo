"use client";

import { useSyncExternalStore } from "react";
import { Alert } from "@mui/material";
import { useTranslations } from "next-intl";

const subscribe = (change: () => void) => {
  window.addEventListener("online", change);
  window.addEventListener("offline", change);
  return () => {
    window.removeEventListener("online", change);
    window.removeEventListener("offline", change);
  };
};

/** Loaded content stays on screen; this only tells the visitor the connection dropped. */
export default function OfflineNotice() {
  const t = useTranslations("common.products");
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  if (online) return null;
  return <Alert severity="warning" sx={{ position: "fixed", insetInline: 16, bottom: { xs: 80, md: 16 }, zIndex: "snackbar", mx: "auto", maxWidth: 480 }}>
    {t("offline")}
  </Alert>;
}
