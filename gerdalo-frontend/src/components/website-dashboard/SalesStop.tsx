"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Stack, TextField, Typography } from "@mui/material";
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { formatMarketplaceDate } from "@/lib/marketplace-format";

const endpoint = "/v1/admin/sales-stop";

type Data = {
  message: string | null;
  history: { id: number; action: string; actor: string; message: string | null; at: string }[];
};

/** "Stop taking orders" and "resume selling" (F-426). Anyone but the general manager sees nothing. */
export default function SalesStop() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [text, setText] = useState("");
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setError(undefined);
    apiClient<Data>(endpoint, { requiresAuth: true, signal: controller.signal, cache: "no-store" })
      .then(setData).catch(error => { if (!controller.signal.aborted) setError(error); });
    return () => controller.abort();
  }, [retry]);

  if (error instanceof ApiError && error.status === 403) return null;
  if (!data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;
  const stopped = data.message !== null;

  async function change() {
    setBusy(true);
    setFailed("");
    try {
      setData(await apiClient<Data>(endpoint, stopped
        ? { method: "DELETE", requiresAuth: true }
        : { method: "PUT", requiresAuth: true, body: JSON.stringify({ message: text }) }));
      setText("");
    } catch (error) {
      setFailed(error instanceof ApiError && error.status === 0 ? "اتصال اینترنت قطع شده است."
        : error instanceof ApiError && error.errors?.message?.[0] || "انجام نشد. دوباره تلاش کنید.");
    } finally {
      setAsk(false);
      setBusy(false);
    }
  }

  return <PanelFormCard>
    <Stack spacing={2}>
      <Typography component="h2" variant="h6">سفارش‌گیری</Typography>
      {stopped
        ? <Alert severity="warning">سفارش‌گیری متوقف است. پیام فعلی: {data.message}</Alert>
        : <>
          <Typography>فروش باز است. با توقف، سفارش تازه در سایت و پنل ثبت نمی‌شود؛ سفارش‌های قبلی تا پایان مهلتشان قابل پرداخت می‌مانند.</Typography>
          <TextField label="پیام توقف برای مشتری" value={text} multiline minRows={2} disabled={busy}
            slotProps={{ htmlInput: { maxLength: 500 } }} onChange={event => setText(event.target.value)} />
        </>}
      {failed && <Alert severity="error">{failed}</Alert>}
      <Button variant={stopped ? "contained" : "outlined"} color={stopped ? "primary" : "error"} sx={{ alignSelf: "flex-start" }}
        disabled={busy || (!stopped && !text.trim())} onClick={() => setAsk(true)}>
        {stopped ? "ازسرگیری فروش" : "توقف سفارش‌گیری"}
      </Button>
      {data.history.length > 0 && <Stack spacing={0.5}>
        <Typography variant="subtitle2">سابقهٔ توقف و ازسرگیری</Typography>
        {data.history.map(row => <Typography key={row.id} variant="body2" sx={{ overflowWrap: "anywhere" }}>
          {row.action === "sales.stopped" ? "توقف" : "ازسرگیری"} · {row.actor} · {formatMarketplaceDate(row.at, "fa", true)}
          {row.action === "sales.stopped" && row.message ? ` · ${row.message}` : ""}
        </Typography>)}
      </Stack>}
    </Stack>
    <PanelConfirmDialog open={ask} busy={busy} cancel="انصراف"
      title={stopped ? "ازسرگیری فروش" : "توقف سفارش‌گیری"} confirm={stopped ? "ازسرگیری فروش" : "توقف سفارش‌گیری"}
      description={stopped ? "پیام توقف برداشته می‌شود و ثبت سفارش دوباره فعال می‌شود." : "از این لحظه سفارش تازه‌ای ثبت نمی‌شود و این پیام نمایش داده می‌شود."}
      onCancel={() => setAsk(false)} onConfirm={() => void change()} />
  </PanelFormCard>;
}
