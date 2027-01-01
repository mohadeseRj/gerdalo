"use client";

import { useState } from "react";
import { Alert, Button, Stack, TextField, Typography } from "@mui/material";
import { date, number } from "./shared";
import { useTranslations } from "next-intl";

/** The link of a manual order with its amount and deadline; copying it again changes neither (F-380). */
export default function PaymentLinkBox({ url, expires, total }: { url: string; expires: string; total: number }) {
  const panelText = useTranslations("panel.paymentLinkBox");
  const [copied, setCopied] = useState<boolean>();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return <Stack spacing={1.5}>
    <Typography component="h2" variant="h6">{panelText("typography")}</Typography>
    <Typography>{panelText("typography2")} {number.format(total)} {panelText("typography3")} {date(expires)}</Typography>
    <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
      <TextField value={url} fullWidth size="small" slotProps={{ htmlInput: { readOnly: true, dir: "ltr", "aria-label": panelText("typography") } }}
        onFocus={event => event.target.select()} />
      <Button variant="outlined" onClick={() => void copy()} sx={{ flexShrink: 0 }}>{panelText("button")}</Button>
    </Stack>
    {copied === true && <Alert severity="success">{panelText("alert")}</Alert>}
    {copied === false && <Alert severity="warning">{panelText("alert2")}</Alert>}
  </Stack>;
}
