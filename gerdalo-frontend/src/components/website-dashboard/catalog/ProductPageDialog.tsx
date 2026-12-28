"use client";

import { Alert, Autocomplete, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Stack, TextField } from "@mui/material";
import { useEffect, useState } from "react";
import apiClient, { ApiError } from "@/lib/api-client";

type Page = { similar_ids: number[]; companion_ids: number[]; choices: { id: number; name: string }[]; slugs: Record<string, string> };
const options = { requiresAuth: true, cache: "no-store" } as const;
const lists = [["similar_ids", "محصولات مشابه"], ["companion_ids", "معمولاً با هم خریده می‌شوند"]] as const;
const languages: Record<string, string> = { fa: "فارسی", en: "انگلیسی" };

/** Hand-picked rows and address of one product page (F-397). */
export default function ProductPageDialog({ product, canUpdate, onClose }: {
  product: { id: number; name: string }; canUpdate: boolean; onClose: () => void;
}) {
  const [data, setData] = useState<Page>();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const endpoint = `/v1/admin/catalog/products/${product.id}/page`;

  useEffect(() => {
    apiClient<Page>(endpoint, options).then(setData).catch(() => setError("دریافت اطلاعات انجام نشد."));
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
      setError(reason instanceof ApiError ? Object.values(reason.errors ?? {})[0]?.[0] ?? reason.message : "ثبت انجام نشد.");
    } finally {
      setSaving(false);
    }
  }

  return <Dialog open onClose={() => !saving && onClose()} fullWidth maxWidth="sm">
    <DialogTitle>صفحهٔ فروشگاه · {product.name}</DialogTitle>
    <DialogContent>
      {!data && !error && <CircularProgress aria-label="در حال دریافت" />}
      <Stack spacing={2} sx={{ pt: 1 }}>
        {data && lists.map(([field, label]) => <Autocomplete key={field} multiple filterSelectedOptions disabled={!canUpdate}
          options={data.choices.map(choice => choice.id)} value={data[field]}
          getOptionLabel={id => data.choices.find(choice => choice.id === id)?.name ?? `#${id}`}
          getOptionDisabled={() => data[field].length >= 12}
          onChange={(_, value) => setData({ ...data, [field]: value })}
          renderInput={params => <TextField {...params} label={label}
            helperText={field === "companion_ids" ? "ردیف با دست‌کم دو محصول نمایش داده می‌شود." : "خالی: محصولات همین دسته نمایش داده می‌شوند."} />} />)}
        {data && Object.entries(data.slugs).map(([locale, slug]) => <TextField key={locale} disabled={!canUpdate}
          label={`بخش نشانی صفحه · ${languages[locale] ?? locale}`} value={slug} helperText="نشانی قبلی به نشانی تازه هدایت می‌شود."
          slotProps={{ htmlInput: { dir: locale === "fa" ? "rtl" : "ltr" } }}
          onChange={event => setData({ ...data, slugs: { ...data.slugs, [locale]: event.target.value } })} />)}
        {error && <Alert severity="error">{error}</Alert>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} disabled={saving}>انصراف</Button>
      <Button variant="contained" onClick={() => void save()} disabled={!data || !canUpdate || saving}>{saving ? "در حال ذخیره…" : "ذخیره"}</Button>
    </DialogActions>
  </Dialog>;
}
