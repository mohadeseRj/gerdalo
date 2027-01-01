"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Stack, TextField, Typography } from "@mui/material";
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { formatMarketplaceDate } from "@/lib/marketplace-format";
import { useTranslations } from "next-intl";

const endpoint = "/v1/admin/sales-stop";

type Data = {
  message: string | null;
  history: { id: number; action: string; actor: string; message: string | null; at: string }[];
};

/** "Stop taking orders" and "resume selling" (F-426). Anyone but the general manager sees nothing. */
export default function SalesStop() {
  const panelText = useTranslations("panel.salesStop");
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
      setFailed(error instanceof ApiError && error.status === 0 ? panelText("offline")
        : error instanceof ApiError && error.errors?.message?.[0] || panelText("failed"));
    } finally {
      setAsk(false);
      setBusy(false);
    }
  }

  return <PanelFormCard>
    <Stack spacing={2}>
      <Typography component="h2" variant="h6">{panelText("typography")}</Typography>
      {stopped
        ? <Alert severity="warning">{panelText("alert")} {data.message}</Alert>
        : <>
          <Typography>{panelText("typography2")}</Typography>
          <TextField label={panelText("label")} value={text} multiline minRows={2} disabled={busy}
            slotProps={{ htmlInput: { maxLength: 500 } }} onChange={event => setText(event.target.value)} />
        </>}
      {failed && <Alert severity="error">{failed}</Alert>}
      <Button variant={stopped ? "contained" : "outlined"} color={stopped ? "primary" : "error"} sx={{ alignSelf: "flex-start" }}
        disabled={busy || (!stopped && !text.trim())} onClick={() => setAsk(true)}>
        {stopped ? panelText("button") : panelText("button2")}
      </Button>
      {data.history.length > 0 && <Stack spacing={0.5}>
        <Typography variant="subtitle2">{panelText("typography3")}</Typography>
        {data.history.map(row => <Typography key={row.id} variant="body2" sx={{ overflowWrap: "anywhere" }}>
          {row.action === "sales.stopped" ? panelText("typography4") : panelText("typography5")} · {row.actor} · {formatMarketplaceDate(row.at, "fa", true)}
          {row.action === "sales.stopped" && row.message ? ` · ${row.message}` : ""}
        </Typography>)}
      </Stack>}
    </Stack>
    <PanelConfirmDialog open={ask} busy={busy} cancel={panelText("cancel")}
      title={stopped ? panelText("button") : panelText("button2")} confirm={stopped ? panelText("button") : panelText("button2")}
      description={stopped ? panelText("description") : panelText("description2")}
      onCancel={() => setAsk(false)} onConfirm={() => void change()} />
  </PanelFormCard>;
}
