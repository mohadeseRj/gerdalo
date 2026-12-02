"use client";

import { useEffect, useState } from "react";
import { Alert, Box, Button, Stack, TextField, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import apiClient from "@/lib/api-client";
import { useAuth } from "@/contexts/AuthContext";
import { hasPermission, SIDEBAR_PERMISSIONS } from "@/lib/permissions";

type Settings = { latest_product_count: number };

export default function HomepageSettingsPage() {
  const t = useTranslations("common.dashboard.homepageSettings");
  const locale = useLocale();
  const { user } = useAuth();
  const authorized = hasPermission(user?.permissions, SIDEBAR_PERMISSIONS.homepageSettings);
  const endpoint = `/${locale}/v1/website/pages/homepage-settings`;
  const [value, setValue] = useState("");
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "loadError" | "saveError" | "saved">("loading");

  useEffect(() => {
    if (!authorized) return;
    const controller = new AbortController();
    apiClient<Settings>(endpoint, { requiresAuth: true, signal: controller.signal, cache: "no-store" }).then(
      data => {
        if (controller.signal.aborted) return;
        setValue(String(data.latest_product_count));
        setStatus("ready");
      },
      () => { if (!controller.signal.aborted) setStatus("loadError"); },
    );
    return () => controller.abort();
  }, [authorized, endpoint]);

  const count = Number(value);
  const valid = Number.isInteger(count) && count >= 1 && count <= 48;

  const save = async () => {
    if (!valid || status === "saving") return;
    setStatus("saving");
    try {
      await apiClient<Settings>(endpoint, {
        method: "PUT", requiresAuth: true, body: JSON.stringify({ latest_product_count: count }),
      });
      setStatus("saved");
    } catch {
      setStatus("saveError");
    }
  };

  if (!authorized) return null;

  return (
    <Box className="wd-card" sx={{ p: 3 }}>
      <Typography component="h1" variant="h5" mb={3}>{t("title")}</Typography>
      {status === "loading" && <Typography role="status">{t("loading")}</Typography>}
      {status === "loadError" && <Alert severity="error">{t("loadError")}</Alert>}
      {status !== "loading" && status !== "loadError" && (
        <Box component="form" onSubmit={event => { event.preventDefault(); void save(); }}>
          <Stack sx={{ gap: 2, alignItems: "flex-start" }}>
            <TextField type="number" label={t("count")} value={value}
              onChange={event => { setValue(event.target.value); setStatus("ready"); }}
              helperText={t("countHelp")} disabled={status === "saving"}
              slotProps={{ htmlInput: { min: 1, max: 48, step: 1, required: true } }} />
            <Button type="submit" variant="contained" disabled={!valid || status === "saving"}>{t("save")}</Button>
            {status === "saveError" && <Alert severity="error">{t("saveError")}</Alert>}
            {status === "saved" && <Alert severity="success">{t("saved")}</Alert>}
          </Stack>
        </Box>
      )}
    </Box>
  );
}
