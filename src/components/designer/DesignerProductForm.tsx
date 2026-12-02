"use client";

import { useEffect, useState } from "react";
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { useFormatter, useTranslations } from "next-intl";
import RichTextEditor from "@/components/common/RichTextEditor";
import { useCatalogUnsaved } from "@/components/website-dashboard/catalog/useCatalogUnsaved";
import apiClient, { ApiError } from "@/lib/api-client";
import {
  designsEndpoint, getProductOptions, getTypePolicies, saveDesignerProduct, submitDesignerProduct,
  type Design, type ModelOption, type Paged, type ProductDetail, type ProductForm, type TypePolicy,
} from "@/services/designerWorkflowService";

export default function DesignerProductForm({ initial }: { initial?: ProductDetail }) {
  const t = useTranslations("designer");
  const format = useFormatter();
  const [product, setProduct] = useState(initial);
  const [form, setForm] = useState<ProductForm>({
    product_type: initial?.product_type ?? "", design_version_id: initial?.design?.id ?? null,
    share_toman: initial?.share_toman ?? null, model_ids: initial?.model_ids ?? [],
    translations: {
      fa: { name: initial?.translations.fa?.name ?? "", description: initial?.translations.fa?.description ?? "" },
      en: { name: initial?.translations.en?.name ?? "", description: initial?.translations.en?.description ?? "" },
    },
  });
  const [baseline, setBaseline] = useState(JSON.stringify(form));
  const [policies, setPolicies] = useState<TypePolicy[]>();
  const [models, setModels] = useState<ModelOption[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [selectedDesign, setSelectedDesign] = useState<number | null>(initial?.design?.design_id ?? null);
  const [versions, setVersions] = useState(initial?.design ? [initial.design] : []);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<"save" | "submit">();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const policy = policies?.find(row => row.product_type === form.product_type);
  const locked = product?.review_status === "pending_review";
  const dirty = JSON.stringify(form) !== baseline;
  const goBack = useCatalogUnsaved(dirty, () => { window.location.assign("/studio/products/"); }, t("unsaved"));

  useEffect(() => {
    const abort = new AbortController();
    getTypePolicies(abort.signal).then(result => setPolicies(result.data)).catch(() => { if (!abort.signal.aborted) setLoadError(true); });
    return () => abort.abort();
  }, [revision]);

  useEffect(() => {
    if (!form.product_type) return;
    const abort = new AbortController();
    const query = new URLSearchParams({ product_type: form.product_type });
    setLoading(true);
    async function listDesigns() {
      const { data } = await apiClient<Paged<Design>>(`${designsEndpoint}?${query}`, { requiresAuth: true, signal: abort.signal });
      setDesigns(data);
    }
    Promise.all([getProductOptions(form.product_type, abort.signal).then(result => setModels(result.data)), listDesigns()])
      .catch(() => { if (!abort.signal.aborted) setLoadError(true); }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [form.product_type, revision]);

  useEffect(() => {
    if (!selectedDesign) return;
    const abort = new AbortController();
    apiClient<{ data: Design }>(`${designsEndpoint}/${selectedDesign}`, { requiresAuth: true, signal: abort.signal })
      .then(result => setVersions(result.data.versions)).catch(() => { if (!abort.signal.aborted) setLoadError(true); });
    return () => abort.abort();
  }, [selectedDesign, revision]);

  const patch = (value: Partial<ProductForm>) => {
    setNotice("");
    setForm(current => ({ ...current, ...value }));
  };
  const chooseType = (type: string) => {
    setSelectedDesign(null);
    setVersions([]);
    setModels([]);
    setDesigns([]);
    patch({ product_type: type, design_version_id: null, model_ids: [], share_toman: null });
  };

  const fieldLabel = (key: string) => {
    const field = `productFields.${key.startsWith("model_ids.") ? "model_ids" : key.replaceAll(".", "_")}`;
    return t.has(field) ? t(field) : t("invalidField");
  };
  const failed = (key: string) => Boolean(errors[key]);
  function showError(problem: unknown) {
    if (problem instanceof ApiError && problem.errors) {
      setErrors(problem.errors);
      setError(t("productValidation"));
    } else {
      setError(t(problem instanceof ApiError && problem.status === 409 ? "productConflict" : "error"));
    }
  }

  async function save(send: boolean) {
    if (busy || locked) return;
    setBusy(send ? "submit" : "save");
    setError("");
    setNotice("");
    setErrors({});
    try {
      let updated = product;
      if (!updated || dirty || !send) {
        updated = (await saveDesignerProduct(form, product)).data;
        if (!product) window.history.replaceState(null, "", `/studio/products/${updated.id}/`);
        setProduct(updated);
        setBaseline(JSON.stringify(form));
      }
      if (send && updated.review_status !== "pending_review") {
        updated = (await submitDesignerProduct(updated)).data;
        setProduct(updated);
      }
      setNotice(t(updated.review_status === "pending_review" ? "productSubmitted" : "saved"));
    } catch (problem) {
      showError(problem);
    } finally {
      setBusy(undefined);
    }
  }

  const disabled = Boolean(busy || locked);
  return (
    <Stack spacing={2} aria-busy={Boolean(busy || loading)}>
      {product && <Typography role="status">{t(`counts.${product.review_status}`)}</Typography>}
      {product?.review_reason && <Alert severity="warning">{t("reason")} — {product.review_reason}</Alert>}
      {locked && <Alert severity="info">{t("productLocked")}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      {loadError && <Alert severity="error" action={<Button onClick={() => { setLoadError(false); setRevision(value => value + 1); }}>{t("retry")}</Button>}>{t("error")}</Alert>}
      {error && <Alert severity="error">
        {error}
        <Box component="ul" sx={{ my: 0 }}>
          {Object.keys(errors).map(key => <li key={key}>{fieldLabel(key)}</li>)}
        </Box>
        {errors.terms && <Button href="/studio/terms/">{t("terms")}</Button>}
      </Alert>}
      <TextField id="designer-product-type" select label={t("productType")} value={form.product_type} disabled={disabled || Boolean(product)}
        onChange={event => chooseType(event.target.value)} error={failed("product_type")}>
        {policies?.map(item => <MenuItem key={item.product_type} value={item.product_type}>{item.product_type}</MenuItem>)}
      </TextField>
      {policies?.length === 0 && <Alert severity="info">{t("noConfiguredTypes")}</Alert>}
      {loading && <Typography role="status">{t("loading")}</Typography>}
      {form.product_type && <>
        <TextField id="designer-product-design" select label={t("productFields.design_version_id")} value={selectedDesign ?? ""} disabled={disabled || loading}
          error={failed("design_version_id")} helperText={failed("design_version_id") ? t("invalidField") : undefined}
          onChange={event => { setSelectedDesign(Number(event.target.value) || null); setVersions([]); patch({ design_version_id: null }); }}>
          <MenuItem value="">{t("none")}</MenuItem>
          {initial?.design && !designs.some(item => item.id === initial.design?.design_id) &&
            <MenuItem value={initial.design.design_id}>{initial.design.original_name}</MenuItem>}
          {designs.map(item => <MenuItem key={item.id} value={item.id}>{item.versions[0]?.original_name ?? item.id}</MenuItem>)}
        </TextField>
        {selectedDesign && <TextField id="designer-product-version" select label={t("designVersion")} value={form.design_version_id ?? ""} disabled={disabled}
          onChange={event => patch({ design_version_id: Number(event.target.value) || null })}>
          <MenuItem value="">{t("none")}</MenuItem>
          {versions.map(item => <MenuItem key={item.id} value={item.id}>{t("termsVersion", { version: item.version })} · {item.original_name}</MenuItem>)}
        </TextField>}
        <Stack component="fieldset" sx={{ m: 0, borderColor: "divider", borderRadius: 2 }} aria-describedby={failed("model_ids") ? "designer-model-error" : undefined}>
          <Typography component="legend">{t("productFields.model_ids")}</Typography>
          {failed("model_ids") && <Typography id="designer-model-error" color="error">{t("invalidField")}</Typography>}
          <FormControlLabel label={t("allModels")} control={<Checkbox disabled={disabled || models.length === 0}
            checked={models.length > 0 && models.every(item => form.model_ids.includes(item.id))}
            onChange={event => patch({ model_ids: event.target.checked ? models.map(item => item.id) : [] })} />} />
          {models.map(item => <FormControlLabel key={item.id} label={item.name} control={<Checkbox disabled={disabled}
            checked={form.model_ids.includes(item.id)} onChange={event => patch({
              model_ids: event.target.checked ? [...form.model_ids, item.id] : form.model_ids.filter(id => id !== item.id),
            })} />} />)}
        </Stack>
        <TextField id="designer-product-share" type="number" label={t("productFields.share_toman")} value={form.share_toman ?? ""} disabled={disabled}
          error={failed("share_toman")} helperText={policy && t("shareRange", { min: format.number(policy.share_min_toman), max: format.number(policy.share_max_toman) })}
          slotProps={{ htmlInput: { min: policy?.share_min_toman ?? 0, max: policy?.share_max_toman, step: 1 } }}
          onChange={event => patch({ share_toman: event.target.value === "" ? null : Number(event.target.value) })} />
      </>}
      {(["fa", "en"] as const).map(locale => (
        <Stack component="section" dir={locale === "fa" ? "rtl" : "ltr"} lang={locale} key={locale} spacing={1}>
          <Typography component="h2" variant="subtitle1">{t(`languages.${locale}`)}</Typography>
          <TextField id={`designer-product-name-${locale}`} label={t("name")} value={form.translations[locale].name}
            disabled={disabled} error={failed(`translations.${locale}.name`)}
            helperText={failed(`translations.${locale}.name`) && t("invalidField")}
            onChange={event => patch({ translations: { ...form.translations, [locale]: { ...form.translations[locale], name: event.target.value } } })} />
          <Typography id={`designer-product-description-${locale}`}>{t("productDescription")}</Typography>
          <RichTextEditor value={form.translations[locale].description} disabled={disabled} minHeight={100} outlined textOnly immediateUpdates
            labelledBy={`designer-product-description-${locale}`} describedBy={failed(`translations.${locale}.description`) ? `designer-description-error-${locale}` : undefined}
            onChange={description => patch({ translations: { ...form.translations, [locale]: { ...form.translations[locale], description } } })} />
          {failed(`translations.${locale}.description`) && <Typography color="error" id={`designer-description-error-${locale}`}>{t("invalidField")}</Typography>}
        </Stack>
      ))}
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button onClick={goBack} disabled={Boolean(busy)}>{t("backToProducts")}</Button>
        {!locked && <>
          <Button onClick={() => void save(false)} loading={busy === "save"} disabled={!policy || Boolean(busy)}>{t("save")}</Button>
          {product?.review_status !== "approved" && <Button variant="contained" onClick={() => void save(true)}
            loading={busy === "submit"} disabled={!policy || Boolean(busy)}>{t("sendToReview")}</Button>}
        </>}
      </Stack>
    </Stack>
  );
}
