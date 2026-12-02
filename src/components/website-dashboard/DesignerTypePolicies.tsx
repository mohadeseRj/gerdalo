"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Button, MenuItem, Paper, Stack, TextField, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { useCatalogUnsaved } from "@/components/website-dashboard/catalog/useCatalogUnsaved";
import apiClient, { ApiError } from "@/lib/api-client";
import { hasPermission } from "@/lib/permissions";
import { typePoliciesEndpoint, typePolicyFields, updateTypePolicy, type TypePolicies } from "@/services/designerWorkflowService";

export default function DesignerTypePolicies() {
  const t = useTranslations("designer");
  const { user, loading } = useAuth();
  const allowed = hasPermission(user?.permissions, "designers.types.manage");
  const [values, setValues] = useState<TypePolicies>();
  const [selected, setSelected] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState(false);
  const [fields, setFields] = useState<Record<string, string[]>>();
  const [revision, setRevision] = useState(0);
  useCatalogUnsaved(dirty, () => {}, t("unsaved"));

  useEffect(() => {
    if (!allowed) return;
    const abort = new AbortController();
    apiClient<TypePolicies>(typePoliciesEndpoint, { requiresAuth: true, signal: abort.signal }).then(result => {
      setValues(result);
      setSelected(result.data[0]?.product_type ?? "");
    }).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [allowed, revision]);

  function choose(type: string) {
    if (dirty && !window.confirm(t("unsaved"))) return;
    setSelected(type);
    setDirty(false);
    setSaved(false);
    setFields(undefined);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setSaving(true);
    setSaved(false);
    setError(false);
    setFields(undefined);
    try {
      const { data } = await updateTypePolicy(selected, Object.fromEntries(typePolicyFields.map(key => [key, Number(form.get(key))])));
      setValues(current => current ? { ...current, data: current.data.map(row => row.product_type === selected ? { ...row, settings: data } : row) } : current);
      setDirty(false);
      setSaved(true);
    } catch (failure) {
      if (failure instanceof ApiError && failure.errors) setFields(failure.errors);
      else setError(true);
    } finally {
      setSaving(false);
    }
  }

  const settings = values?.data.find(row => row.product_type === selected)?.settings;
  if (loading) return <Typography role="status">{t("loading")}</Typography>;
  if (!allowed) return <Alert severity="warning">{t("forbidden")}</Alert>;
  return <Paper sx={{ p: 3 }}>
    <Stack spacing={2} sx={{ maxWidth: 560 }}>
      <Typography variant="h5" component="h1">{t("typePolicies")}</Typography>
      {error && <Alert severity="error" action={!values && <Button onClick={() => { setError(false); setRevision(value => value + 1); }}>{t("retry")}</Button>}>{t("error")}</Alert>}
      {saved && <Alert severity="success">{t("saved")}</Alert>}
      {!values && !error && <Typography role="status">{t("loading")}</Typography>}
      {values && !selected && <Alert severity="info">{t("noProductTypes")}</Alert>}
      {values && selected && <>
        <TextField id="designer-type-policy" select value={selected} label={t("productType")} onChange={event => choose(event.target.value)} disabled={saving}>
          {values.data.map(type => <MenuItem key={type.product_type} value={type.product_type}>{type.product_type}</MenuItem>)}
        </TextField>
        <Stack key={selected} component="form" spacing={2} onSubmit={submit} onChange={() => setDirty(true)} aria-busy={saving}>
          {typePolicyFields.map(key => (
            <TextField key={key} id={`designer-policy-${key}`} name={key} label={t(`policy.${key}`)} type="number" required disabled={saving}
              defaultValue={settings?.[key] ?? (key === "max_pixels" || key === "max_bytes" ? values.defaults[key] : "")}
              error={Boolean(fields?.[key])} helperText={fields?.[key] && t("invalidField")}
              slotProps={{ htmlInput: { min: key.startsWith("share_") ? 0 : 1, step: 1 } }} />
          ))}
          <Button type="submit" variant="contained" loading={saving}>{t("save")}</Button>
        </Stack>
      </>}
    </Stack>
  </Paper>;
}
