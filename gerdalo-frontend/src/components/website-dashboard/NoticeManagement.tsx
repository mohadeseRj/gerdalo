"use client";

import { Alert, Button, MenuItem, Stack, TextField, Typography } from "@mui/material";
import Link from "next/link";
import { useEffect, useState } from "react";
import { PanelForm, PanelFormCard } from "@/components/panel/PanelForm";
import apiClient from "@/lib/api-client";
import { formatMarketplaceDate } from "@/lib/marketplace-format";
import { useTranslations } from "next-intl";

type Text = { fa: string; en: string };
type Management = {
  editable: boolean;
  templates: Record<string, { title: Text; body: Text }>;
  inbox: { title: string; message: string; time: string; path: string | null }[];
  failed: { notice_id: string; channel: string; section: string; attempts: number; updated_at: string; retry: boolean }[];
};

const endpoint = "/v1/admin/notifications/";
const options = { requiresAuth: true, cache: "no-store" } as const;

export default function NoticeManagement() {
  const panelText = useTranslations("panel.noticeManagement");
  const [data, setData] = useState<Management>();
  const [event, setEvent] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [saved, setSaved] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setError(false);
    apiClient<{ data: Management }>(endpoint + "management", { ...options, signal: abort.signal })
      .then(result => { if (!abort.signal.aborted) setData(result.data); })
      .catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [reload]);

  async function submit(path: string, body?: Text) {
    setBusy(true);
    setError(false);
    setSaved(false);
    try {
      const result = await apiClient<{ data: Management }>(endpoint + path, {
        ...options, method: body ? "PUT" : "POST", body: body && JSON.stringify(body),
      });
      setData(result.data);
      setSaved(!!body);
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  const template = data?.templates[event];
  return <Stack spacing={2}>
    {error && <Alert severity="error" action={<Button onClick={() => setReload(value => value + 1)}>{panelText("retry")}</Button>}>

     {panelText("alert")}
    </Alert>}
    {!data ? !error && <Typography role="status">{panelText("typography")}</Typography> : <>
      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{panelText("typography2")}</Typography>
          {!data.inbox.length && <Typography>{panelText("typography3")}</Typography>}
          {data.inbox.map((item, index) => <Stack key={index}>
            <Typography fontWeight={700}>{item.title}</Typography>
            <Typography>{item.message}</Typography>
            <Typography variant="caption">{formatMarketplaceDate(item.time, "fa", true)}</Typography>
            {item.path && <Button component={Link} href={item.path} variant="outlined" sx={{ alignSelf: "flex-start" }}>{panelText("button")}</Button>}
          </Stack>)}
        </Stack>
      </PanelFormCard>
      <PanelFormCard>
        <Stack spacing={2}>
          <Typography variant="h6">{panelText("typography4")}</Typography>
          {!data.failed.length && <Typography>{panelText("typography5")}</Typography>}
          {data.failed.map(item => <Stack key={item.notice_id} direction="row" flexWrap="wrap" alignItems="center" gap={1}>
            <Typography>{item.channel === "bale" ? panelText("typography6") : panelText("typography7")} · {item.attempts.toLocaleString("fa")} {panelText("typography8")}</Typography>
            <Typography>{formatMarketplaceDate(item.updated_at, "fa", true)}</Typography>
            {item.retry && <Button disabled={busy} onClick={() => submit("retry/" + item.notice_id)}>{panelText("button2")}</Button>}
          </Stack>)}
        </Stack>
      </PanelFormCard>
      {!!Object.keys(data.templates).length && <PanelFormCard>
        <PanelForm key={event} busy={busy} onSubmit={async form => {
          const values = new FormData(form.currentTarget);
          await submit("templates/" + event, { fa: String(values.get("fa")), en: String(values.get("en")) });
        }}>
          <Typography variant="h6">{panelText("typography9")}</Typography>
          <TextField select label={panelText("label")} value={event} disabled={busy} onChange={e => { setEvent(e.target.value); setSaved(false); }}>
            {Object.entries(data.templates).map(([key, item]) => <MenuItem key={key} value={key}>{item.title.fa}</MenuItem>)}
          </TextField>
          {template && <>
            <TextField name="fa" label={panelText("label2")} multiline required defaultValue={template.body.fa} disabled={!data.editable || busy} />
            <TextField name="en" label={panelText("label3")} multiline required defaultValue={template.body.en} disabled={!data.editable || busy}
              slotProps={{ htmlInput: { dir: "ltr" } }} />
            {saved && <Alert severity="success">{panelText("alert2")}</Alert>}
            {data.editable && <Button type="submit" variant="contained" loading={busy}>{panelText("save")}</Button>}
          </>}
        </PanelForm>
      </PanelFormCard>}
    </>}
  </Stack>;
}
