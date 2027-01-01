"use client";

import { useCallback, useEffect, useState } from "react";
import { Alert, Box, Button, Stack, TextField, Typography } from "@mui/material";
import { PanelSectionState } from "@/components/panel/PanelSectionState";
import apiClient, { ApiError } from "@/lib/api-client";
import { adminDesignersEndpoint as endpoint } from "@/services/designerAdminService";
import { mediaUrl } from "@/lib/site-content";
import { useTranslations } from "next-intl";

type Row = { title: string | null; description: string | null; image: string | null };
type Seo = Partial<Record<"fa" | "en", Row>>;
const options = { requiresAuth: true, cache: "no-store" } as const;
const empty: Row = { title: null, description: null, image: null };

/** Search and share texts of the public page; an empty field stays automatic (F-443). */
export default function DesignerSeoForm({ id }: { id: number }) {
  const panelText = useTranslations("panel.designerSeoForm");
  const [value, setValue] = useState<Seo>();
  const [error, setError] = useState<unknown>();
  const [notice, setNotice] = useState<{ text: string; failed?: boolean }>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError(undefined);
    apiClient<{ data: Seo }>(`${endpoint}/${id}/seo`, options).then(result => setValue(result.data)).catch(setError);
  }, [id]);
  useEffect(load, [load]);

  if (!value) return <PanelSectionState error={error} retry={load} />;

  const change = (locale: "fa" | "en", patch: Partial<Row>) => {
    setNotice(undefined);
    setValue(current => ({ ...current, [locale]: { ...empty, ...current?.[locale], ...patch } }));
  };
  const fail = (reason: unknown) => setNotice({
    failed: true, text: reason instanceof ApiError ? Object.values(reason.errors ?? {})[0]?.[0] ?? reason.message : panelText("text"),
  });

  async function upload(locale: "fa" | "en", file: File) {
    setBusy(true);
    const body = new FormData();
    body.append("image", file);
    try {
      change(locale, { image: (await apiClient<{ url: string }>(`${endpoint}/seo-image`, { ...options, method: "POST", body })).url });
    } catch (reason) { fail(reason); } finally { setBusy(false); }
  }

  async function save() {
    setBusy(true);
    try {
      const result = await apiClient<{ data: Seo }>(`${endpoint}/${id}/seo`, {
        ...options, method: "PUT",
        body: JSON.stringify({ seo: { fa: { ...empty, ...value?.fa }, en: { ...empty, ...value?.en } } }),
      });
      setValue(result.data);
      setNotice({ text: panelText("text2") });
    } catch (reason) { fail(reason); } finally { setBusy(false); }
  }

  return (
    <Stack spacing={2}>
      <Typography fontWeight={700}>{panelText("typography")}</Typography>
      <Typography variant="body2" color="text.secondary">{panelText("typography2")}</Typography>
      {(["fa", "en"] as const).map(locale => {
        const row = value[locale] ?? empty;
        const language = locale === "fa" ? panelText("language") : panelText("language2");
        return <Stack key={locale} spacing={1.5}>
          <TextField size="small" label={panelText("label", { language: language })} value={row.title ?? ""} disabled={busy}
            slotProps={{ htmlInput: { maxLength: 120, dir: locale === "fa" ? "rtl" : "ltr" } }}
            onChange={event => change(locale, { title: event.target.value })} />
          <TextField size="small" multiline label={panelText("label2", { language: language })} value={row.description ?? ""} disabled={busy}
            slotProps={{ htmlInput: { maxLength: 320, dir: locale === "fa" ? "rtl" : "ltr" } }}
            onChange={event => change(locale, { description: event.target.value })} />
          <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}>
            {row.image && <Box component="img" src={mediaUrl(row.image)} alt="" sx={{ width: 96, height: 64, objectFit: "contain", bgcolor: "action.hover", borderRadius: 1 }} />}
            <Button component="label" variant="outlined" disabled={busy}>
             {panelText("button", { language: language })}
              <input hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void upload(locale, file);
              }} />
            </Button>
            {row.image && <Button disabled={busy} onClick={() => change(locale, { image: null })}>{panelText("button2")}</Button>}
          </Stack>
        </Stack>;
      })}
      {notice && <Alert severity={notice.failed ? "error" : "success"}>{notice.text}</Alert>}
      <Button variant="contained" onClick={() => void save()} loading={busy} sx={{ alignSelf: "flex-start" }}>{panelText("button3")}</Button>
    </Stack>
  );
}
