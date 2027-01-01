"use client";

import { useEffect, useState } from "react";
import { Alert, Button, FormControlLabel, IconButton, Radio, Stack, Switch, Typography } from "@mui/material";
import { ArrowDownward, ArrowUpward } from "@mui/icons-material";
import { PanelFormCard } from "@/components/panel/PanelForm";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { useTranslations } from "next-intl";

const endpoint = "/v1/admin/language-settings";

type Settings = { languages: { code: string; name: string; is_active: boolean }[]; default: string; editable: boolean };

/** Active languages, the default one and their order (F-420). */
export default function LanguageSettings() {
  const panelText = useTranslations("panel.languageSettings");
  const [data, setData] = useState<Settings>();
  const [error, setError] = useState<unknown>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string }>();

  useEffect(() => {
    setError(undefined);
    apiClient<Settings>(endpoint, { requiresAuth: true, cache: "no-store" }).then(setData).catch(setError);
  }, [retry]);

  if (error || !data) return <PanelSectionState error={error} retry={() => setRetry(retry + 1)} />;

  const change = (next: Partial<Settings>) => { setData({ ...data, ...next }); setMessage(undefined); };
  function move(index: number, step: number) {
    const next = [...data!.languages];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    change({ languages: next });
  }
  async function save() {
    setBusy(true);
    try {
      setData(await apiClient<Settings>(endpoint, {
        method: "PUT", requiresAuth: true, body: JSON.stringify({ languages: data!.languages, default: data!.default }),
      }));
      setMessage({ ok: true, text: panelText("text") });
    } catch (error) {
      const invalid = error instanceof ApiError ? error.errors?.default?.[0] : undefined;
      setMessage({
        ok: false,
        text: invalid ?? (error instanceof ApiError && !error.status ? panelText("text2") : panelText("failed")),
      });
    } finally {
      setBusy(false);
    }
  }

  return <PanelFormCard>
    <Stack spacing={2}>
      <Typography variant="h6">{panelText("typography")}</Typography>
      <Typography variant="body2" color="text.secondary">{panelText("typography2")}</Typography>
      {data.languages.map((language, index) => <Stack key={language.code} direction="row" alignItems="center" flexWrap="wrap" gap={1}>
        <FormControlLabel sx={{ flex: 1 }} label={language.name} control={<Switch checked={language.is_active}
          disabled={!data.editable || busy || data.default === language.code}
          onChange={(_, checked) => change({ languages: data.languages.map(row => row.code === language.code ? { ...row, is_active: checked } : row) })} />} />
        <FormControlLabel label={panelText("label")} control={<Radio checked={data.default === language.code}
          disabled={!data.editable || busy || !language.is_active} inputProps={{ "aria-label": panelText("arialabel", { name: language.name }) }}
          onChange={() => change({ default: language.code })} />} />
        {data.editable && <>
          <IconButton aria-label={panelText("arialabel2", { name: language.name })} disabled={busy || index === 0} onClick={() => move(index, -1)}><ArrowUpward /></IconButton>
          <IconButton aria-label={panelText("arialabel3", { name: language.name })} disabled={busy || index === data.languages.length - 1} onClick={() => move(index, 1)}><ArrowDownward /></IconButton>
        </>}
      </Stack>)}
      {message && <Alert severity={message.ok ? "success" : "error"}>{message.text}</Alert>}
      {data.editable && <Button variant="contained" disabled={busy} onClick={() => void save()} sx={{ alignSelf: "flex-start" }}>{panelText("button")}</Button>}
    </Stack>
  </PanelFormCard>;
}
