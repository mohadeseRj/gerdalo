"use client";

import { useState } from "react";
import { Button, Stack, Typography } from "@mui/material";
import { useFormatter, useTranslations } from "next-intl";
import { designerEndpoint } from "@/services/designerService";
import { designBlob } from "@/services/designerWorkflowService";

type Area = { name: string; width_mm: number; height_mm: number; safe_margin_mm: number };

export default function PrintTemplate({ model, area, index }: { model: number; area: Area; index: number }) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations("studio");
  const fmt = useFormatter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function download() {
    setBusy(true);
    setError(false);
    try {
      const file = await designBlob(designerEndpoint + "/templates/" + model + "/" + index);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "template-" + model + "-" + index + ".pdf";
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return <Stack spacing={0.5} alignItems="start">
    <Button loading={busy} onClick={download}>{t("printTemplate")} · {area.name} {interfaceText("pdf")}</Button>
    <Typography variant="body2">
      {fmt.number(area.width_mm)} × {fmt.number(area.height_mm)} {t("millimeters")} · {t("safeMargin")} {fmt.number(area.safe_margin_mm)} {t("millimeters")}
    </Typography>
    {error && <Typography color="error">{t("error")}</Typography>}
  </Stack>;
}
