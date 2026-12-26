"use client";

import { useSyncExternalStore } from "react";
import { useTranslations } from "next-intl";
import { Alert } from "@mui/material";

function subscribe(update: () => void) {
  window.addEventListener("offline", update);
  window.addEventListener("online", update);
  return () => {
    window.removeEventListener("offline", update);
    window.removeEventListener("online", update);
  };
}

export default function ConnectionNotice() {
  const t = useTranslations("common.api.errors");
  const online = useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
  return online ? null : <Alert severity="warning">{t("offline")}</Alert>;
}
