"use client";

import { Alert, Autocomplete, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from "@mui/material";
import { useEffect, useState } from "react";
import apiClient, { ApiError } from "@/lib/api-client";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

type Page = { similar_ids: number[]; companion_ids: number[]; choices: { id: number; name: string }[]; slugs: Record<string, string> };
const options = { requiresAuth: true, cache: "no-store" } as const;
const lists = [["similar_ids", panelMessages.productPageDialog.lists], ["companion_ids", panelMessages.productPageDialog.lists2]] as const;
const languages: Record<string, string> = { fa: panelMessages.productPageDialog.fa, en: panelMessages.productPageDialog.en };

/** Hand-picked rows and address of one product page (F-397). */
export default function ProductPageDialog({ product, canUpdate, onClose }: {
  product: { id: number; name: string }; canUpdate: boolean; onClose: () => void;
}) {
  const panelText = useTranslations("panel.productPageDialog");
  const [data, setData] = useState<Page>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const endpoint = `/v1/admin/catalog/products/${product.id}/page`;

  useEffect(() => {
    apiClient<Page>(endpoint, options).then(setData).catch(() => setError(panelText("productPageDialog")));
  }, [endpoint]);

  async function save() {
    if (!data) return;
    setSaving(true);
    setError("");
    try {
      await apiClient<Page>(endpoint, { ...options, method: "PUT", body: JSON.stringify({
        similar_ids: data.similar_ids, companion_ids: data.companion_ids, slugs: data.slugs,
      }) });
      onClose();
    } catch (reason) {
      setError(reason instanceof ApiError ? Object.values(reason.errors ?? {})[0]?.[0] ?? reason.message : panelText("productPageDialog2"));
    } finally {
      setSaving(false);
    }
  }

  return <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
    <DialogTitle>{panelText("dialogTitle")} {product.name}</DialogTitle>
    <DialogContent>
      {!data && !error && <CircularProgress aria-label={panelText("arialabel")} />}
      <Stack spacing={2} sx={{ pt: 1 }}>
        {data && lists.map(([field, label]) => <Autocomplete key={field} multiple filterSelectedOptions disabled={!canUpdate}
          options={data.choices.map(choice => choice.id)} value={data[field]}
          getOptionLabel={id => data.choices.find(choice => choice.id === id)?.name ?? `#${id}`}
          getOptionDisabled={() => data[field].length >= 12}
          onChange={(_, value) => setData({ ...data, [field]: value })}
          renderInput={params => <TextField {...params} label={label}
            helperText={field === "companion_ids" ? panelText("helperText") : panelText("helperText2")} />} />)}
        {data && Object.entries(data.slugs).map(([locale, slug]) => <TextField key={locale} disabled={!canUpdate}
          label={panelText("label", { value: languages[locale] ?? locale })} value={slug} helperText={panelText("helperText3")}
          slotProps={{ htmlInput: { dir: locale === "fa" ? "rtl" : "ltr" } }}
          onChange={event => setData({ ...data, slugs: { ...data.slugs, [locale]: event.target.value } })} />)}
        {error && <Alert severity="error">{error}</Alert>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} disabled={saving}>{panelText("cancel")}</Button>
      <Button variant="contained" onClick={() => void save()} disabled={!data || !canUpdate || saving}>{saving ? panelText("button") : panelText("save")}</Button>
    </DialogActions>
  </Dialog>;
}
