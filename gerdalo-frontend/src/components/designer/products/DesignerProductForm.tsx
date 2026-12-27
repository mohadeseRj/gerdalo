"use client";
import { submitOnce } from "@/lib/submit-once";

import { useEffect, useId, useState } from "react";
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Slider, Stack, Step, StepLabel, Stepper, TextField, Typography } from "@mui/material";
import PanelLanguageTabs from "@/components/panel/PanelLanguageTabs";
import { PanelFeedback } from "@/components/panel/PanelList";
import { useFormatter, useTranslations } from "next-intl";
import RichTextEditor from "@/components/common/RichTextEditor";
import ProductTaxonomyFields from "@/components/catalog/ProductTaxonomyFields";
import ProductAttributeFields, { useProductAttributeFields } from "@/components/catalog/ProductAttributeFields";
import { scopedAttributes } from "@/services/catalogAttributesService";
import DesignPreview from "@/components/panel/DesignPreview";
import DesignUpload from "@/components/designer/products/DesignUpload";
import { usePanelUnsaved } from "@/components/panel/usePanelUnsaved";
import apiClient, { ApiError } from "@/lib/api-client";
import { estimatedProductPrices, productSteps, stepForProductField } from "@/lib/designer-product-form";
import {
  designerAttributePath, designsEndpoint, getProductOptions, getTypePolicies, saveDesignerProduct, saveDesignerProductTaxonomies, submitDesign, submitDesignerProduct,
  type Design, type DesignVersion, type ModelOption, type Paged, type ProductDetail, type ProductForm, type TypePolicy,
} from "@/services/designerWorkflowService";

export default function DesignerProductForm({ initial }: { initial?: ProductDetail }) {
  const t = useTranslations("designer");
  const pricing = useTranslations("common.pricing");
  const taxonomy = useTranslations("taxonomyPanel");
  const attributes = useTranslations("common.catalogAttributes");
  const format = useFormatter();
  const [product, setProduct] = useState(initial);
  const [form, setForm] = useState<ProductForm>({
    product_type: initial?.product_type ?? "", design_version_id: initial?.design?.id ?? null,
    share_toman: initial?.share_toman ?? null, model_ids: initial?.model_ids ?? [],
    design_factor: initial?.design_factor ?? 100,
    collection_ids: initial?.collection_ids ?? [], tag_ids: initial?.tag_ids ?? [],
    translations: {
      fa: { name: initial?.translations.fa?.name ?? "", description: initial?.translations.fa?.description ?? "" },
      en: { name: initial?.translations.en?.name ?? "", description: initial?.translations.en?.description ?? "" },
    },
  });
  const [baseline, setBaseline] = useState(JSON.stringify(form));
  const [policies, setPolicies] = useState<TypePolicy[]>();
  const [models, setModels] = useState<ModelOption[]>([]);
  const [designs, setDesigns] = useState<Design[]>([]);
  const [designPage, setDesignPage] = useState({ current_page: 1, last_page: 1 });
  const [selectedDesign, setSelectedDesign] = useState<number | null>(initial?.design?.design_id ?? null);
  const [versions, setVersions] = useState(initial?.design ? [initial.design] : []);
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState<"save" | "submit">();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [loadError, setLoadError] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [step, setStep] = useState(0);
  const [language, setLanguage] = useState<"fa" | "en">("fa");
  const languageTabsId = useId();
  const languages = (["fa", "en"] as const).map(code => ({ code, name: t(`languages.${code}`) }));
  function showField(field: string) {
    setStep(stepForProductField(field));
    if (field.startsWith("translations.fa.")) setLanguage("fa");
    if (field.startsWith("translations.en.")) setLanguage("en");
  }
  const [uploading, setUploading] = useState(false);
  const [unuploaded, setUnuploaded] = useState(false);
  const policy = policies?.find(row => row.product_type === form.product_type);
  const attributeState = useProductAttributeFields(designerAttributePath(product, form.product_type, form.model_ids));
  const pendingAttributes = !!form.attributes?.length && (attributeState.loading || attributeState.error);
  const locked = product?.review_status === "pending_review";
  const chosenVersion = versions.find(item => item.id === form.design_version_id);
  const priced = models.filter(model => model.price_ready && form.model_ids.includes(model.id));
  const legacy = models.filter(model => !model.price_ready && form.model_ids.includes(model.id));
  const priceEstimate = estimatedProductPrices(legacy, form.model_ids, form.share_toman);
  const [estimates, setEstimates] = useState<ModelOption[]>([]);
  const dirty = JSON.stringify(form) !== baseline || unuploaded;
  const previous = JSON.parse(baseline) as ProductForm;
  const selectionsChanged = JSON.stringify([form.collection_ids, form.tag_ids]) !== JSON.stringify([previous.collection_ids, previous.tag_ids]);
  const onlyMembership = selectionsChanged && JSON.stringify(form) === JSON.stringify({
    ...previous, collection_ids: form.collection_ids, tag_ids: form.tag_ids,
  });
  const goBack = usePanelUnsaved(dirty, () => { window.location.assign("/studio/products/"); }, t("unsaved"));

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
      const result = await apiClient<Paged<Design>>(`${designsEndpoint}?${query}`, { requiresAuth: true, signal: abort.signal });
      setDesignPage(result);
      setDesigns(result.data);
    }
    Promise.all([getProductOptions(form.product_type, abort.signal).then(result => setModels(result.data)), listDesigns()])
      .catch(() => { if (!abort.signal.aborted) setLoadError(true); }).finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [form.product_type, revision]);

  useEffect(() => {
    if (!form.product_type || step !== 3) return;
    const controller = new AbortController();
    setEstimates([]);
    const timer = setTimeout(() => {
      getProductOptions(form.product_type, controller.signal, form.design_factor)
        .then(result => setEstimates(result.data))
        .catch(() => { if (!controller.signal.aborted) setError(pricing("error")); });
    }, 350);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [form.product_type, form.design_factor, step, pricing]);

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
    setUnuploaded(false);
    patch({ product_type: type, design_version_id: null, model_ids: [], share_toman: null });
  };

  const fieldLabel = (key: string) => {
    if (key.startsWith("attributes")) return attributes("attributes");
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

  function uploaded(version: DesignVersion) {
    setSelectedDesign(version.design_id);
    setVersions(current => [version, ...current.filter(row => row.design_id === version.design_id && row.id !== version.id)]);
    setDesigns(current => [{ id: version.design_id, product_type: form.product_type, versions: [version] }, ...current.filter(row => row.id !== version.design_id)]);
    patch({ design_version_id: version.id });
  }

  async function sendDesign(version: DesignVersion) {
    setUploading(true);
    setError("");
    try { uploaded(await submitDesign(version)); }
    catch (failure) { showError(failure); }
    finally { setUploading(false); }
  }

  async function moreDesigns() {
    const type = form.product_type;
    const query = new URLSearchParams({ product_type: type, page: String(designPage.current_page + 1) });
    setLoading(true);
    try {
      const page = await apiClient<Paged<Design>>(`${designsEndpoint}?${query}`, { requiresAuth: true });
      setDesignPage(page);
      setDesigns(current => [...current, ...page.data.filter(item => !current.some(row => row.id === item.id))]);
    } catch {
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }

  const [runSubmit] = useState(submitOnce);
  async function save(send: boolean) {
    if (busy || (locked && !onlyMembership) || uploading || pendingAttributes) return;
    setBusy(send ? "submit" : "save");
    setError("");
    setNotice("");
    setErrors({});
    try {
      let updated = product;
      if (!updated || dirty || !send) {
        const submitted = { ...form, attributes: scopedAttributes(form.attributes, attributeState.fields) };
        updated = (await (product && onlyMembership ? saveDesignerProductTaxonomies(form, product) : saveDesignerProduct(submitted, product))).data;
        if (!product) window.history.replaceState(null, "", `/studio/products/${updated.id}/`);
        setProduct(updated);
        const clean = { ...form };
        delete clean.attributes;
        setForm(clean);
        setBaseline(JSON.stringify(clean));
      }
      if (send && updated.review_status !== "pending_review") {
        updated = (await submitDesignerProduct(updated)).data;
        setProduct(updated);
      }
      setNotice(t(send && updated.review_status === "pending_review" ? "productSubmitted" : "saved"));
    } catch (problem) {
      showError(problem);
    } finally {
      setBusy(undefined);
    }
  }

  const disabled = Boolean(busy || locked || uploading);
  const last = productSteps.length - 1;
  const at = (index: number) => locked || step === index;
  return (
    <Stack spacing={2} aria-busy={Boolean(busy || loading)}>
      {product && <Typography role="status">{t(`counts.${product.review_status}`)}</Typography>}
      {product?.review_reason && <Alert severity="warning">{t("reason")} — {product.review_reason}</Alert>}
      {locked && <Alert severity="info">{t("productLocked")}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      <PanelFeedback error={loadError ? t("error") : undefined}
        retry={{ label: t("retry"), run: () => { setLoadError(false); setRevision(value => value + 1); } }} />
      {error && <Alert severity="error">
        {error}
        <Box component="ul" sx={{ my: 0 }}>
          {Object.entries(errors).map(([key, messages]) => <li key={key}>
            <Button size="small" onClick={() => showField(key)}>{fieldLabel(key)}</Button>
            {messages.map(message => {
              const label = `productIssues.${message.replaceAll(".", "_")}`;
              return t.has(label) ? <Typography component="span" variant="body2" key={message}>{t(label)}</Typography> : null;
            })}
          </li>)}
        </Box>
        {errors.terms && <Button href="/studio/terms/">{t("terms")}</Button>}
      </Alert>}
      {!locked && <>
        <Stepper activeStep={step} alternativeLabel sx={{ display: { xs: "none", sm: "flex" } }} aria-label={t("formSteps")}>
          {productSteps.map(key => <Step key={key}><StepLabel>{t(`wizard.${key}`)}</StepLabel></Step>)}
        </Stepper>
        <Typography component="h2" variant="h6">{t("currentStep", { number: step + 1, total: productSteps.length, name: t(`wizard.${productSteps[step]}`) })}</Typography>
      </>}
      {at(0) && <>
        <TextField id="designer-product-type" select label={t("productType")} value={form.product_type} disabled={disabled || Boolean(product) || loading}
          onChange={event => chooseType(event.target.value)} error={failed("product_type")}>
          {(policies ?? []).map(item => <MenuItem key={item.product_type} value={item.product_type}>{item.product_type}</MenuItem>)}
        </TextField>
        {policies?.length === 0 && <Alert severity="info">{t("noConfiguredTypes")}</Alert>}
      </>}
      <PanelFeedback loading={loading ? t("loading") : undefined} />
      {form.product_type && <Stack spacing={2} sx={{ display: at(1) ? "flex" : "none" }}>
        <TextField id="designer-product-design" select label={t("productFields.design_version_id")} value={selectedDesign ?? ""} disabled={disabled || loading}
          error={failed("design_version_id")} helperText={failed("design_version_id") ? t("invalidField") : undefined}
          onChange={event => { setSelectedDesign(Number(event.target.value) || null); setVersions([]); patch({ design_version_id: null }); }}>
          <MenuItem value="">{t("none")}</MenuItem>
          {initial?.design && !designs.some(item => item.id === initial.design?.design_id) &&
            <MenuItem value={initial.design.design_id}>{initial.design.original_name}</MenuItem>}
          {designs.map(item => <MenuItem key={item.id} value={item.id}>{item.versions[0]?.original_name ?? item.id}</MenuItem>)}
        </TextField>
        {designPage.current_page < designPage.last_page && <Button disabled={loading || disabled} onClick={() => void moreDesigns()}>{t("moreDesigns")}</Button>}
        {selectedDesign && <TextField id="designer-product-version" select label={t("designVersion")} value={form.design_version_id ?? ""} disabled={disabled}
          onChange={event => patch({ design_version_id: Number(event.target.value) || null })}>
          <MenuItem value="">{t("none")}</MenuItem>
          {versions.map(item => <MenuItem key={item.id} value={item.id}>{t("termsVersion", { version: item.version })} · {item.original_name}</MenuItem>)}
        </TextField>}
        {!locked && policy && <DesignUpload key={policy.product_type} policy={policy} design={selectedDesign}
          disabled={Boolean(busy || loading)} onUpload={uploaded} onBusy={setUploading} onFile={setUnuploaded} />}
        {chosenVersion && <>
          <Typography variant="body2">{t(`designReview.${chosenVersion.review_status ?? "pending"}`)}</Typography>
          {chosenVersion.review_reason && <Alert severity="warning">{t("reason")} — {chosenVersion.review_reason}</Alert>}
          {chosenVersion.review_status === "draft" && !locked && <Button disabled={disabled}
            onClick={() => void sendDesign(chosenVersion)}>{t("submitDesignDraft")}</Button>}
          <DesignPreview version={chosenVersion} />
        </>}
      </Stack>}
      {form.product_type && at(2) &&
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
          {!loading && models.length === 0 && <Typography>{t("noModels")}</Typography>}
        </Stack>}
      {form.product_type && at(3) && <>
        <Typography>{pricing("factor")} · {format.number((form.design_factor ?? 100) / 100)}</Typography>
        <Slider aria-label={pricing("factor")} disabled={disabled} min={0} max={product?.factor_limit ?? 300} step={1}
          value={form.design_factor ?? 100} onChange={(_, value) => patch({ design_factor: Number(value) })} />
        {priced.length > 0 && <Stack gap={1}>
          <Typography>{pricing("buyer")} / {pricing("net")}</Typography>
          {estimates.filter(model => model.price_ready && form.model_ids.includes(model.id)).flatMap(model =>
            model.variants.map(item => <Typography key={item.id}>{model.name} · {item.name} — {format.number(item.estimate?.unit ?? 0)} / {format.number(item.estimate?.design ?? 0)}</Typography>))}
        </Stack>}
        {legacy.length > 0 && <Alert severity="warning">{pricing("incomplete")}</Alert>}
        {legacy.length > 0 && <>
        {policy && policy.share_max_toman > policy.share_min_toman && <Slider aria-label={t("productFields.share_toman")} disabled={disabled}
          min={policy.share_min_toman} max={policy.share_max_toman} step={policy.share_max_toman - policy.share_min_toman >= 10000 ? 1000 : 1}
          value={form.share_toman ?? policy.share_min_toman} valueLabelDisplay="auto" valueLabelFormat={value => format.number(value)}
          onChange={(_, value) => patch({ share_toman: Array.isArray(value) ? value[0] : value })} sx={{ mx: 1, width: "auto" }} />}
        <TextField id="designer-product-share" label={t("productFields.share_toman")} value={form.share_toman ?? ""} disabled={disabled}
          error={failed("share_toman")} helperText={policy && t("shareRange", { min: format.number(policy.share_min_toman), max: format.number(policy.share_max_toman) })}
          slotProps={{ htmlInput: { inputMode: "numeric", pattern: "[0-9]*", dir: "ltr" } }}
          onChange={event => {
            const digits = event.target.value
              .replace(/[۰-۹]/g, d => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
              .replace(/[٠-٩]/g, d => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
              .replace(/\D/g, "");
            if (digits === "") return patch({ share_toman: null });
            const value = Number(digits);
            if (policy && value > policy.share_max_toman) return;
            patch({ share_toman: value });
          }}
          onBlur={() => {
            if (policy && form.share_toman !== null && form.share_toman < policy.share_min_toman) patch({ share_toman: policy.share_min_toman });
          }} />
        {priceEstimate.length > 0 && <Box component="ul" sx={{ my: 0 }}>
          {priceEstimate.map(price => <li key={price.id}>{t("estimatedPrice", {
            label: price.label, base: format.number(price.base), total: format.number(price.total),
          })}</li>)}
        </Box>}
        </>}
      </>}
      {at(4) && <Stack spacing={2}>
        <PanelLanguageTabs id={languageTabsId} label={t("profileLanguages")} active={language} languages={languages} onChange={setLanguage} />
        {languages.map(({ code: locale }) => language === locale && (
        <Stack role="tabpanel" id={`${languageTabsId}-panel-${locale}`} aria-labelledby={`${languageTabsId}-tab-${locale}`}
          dir={locale === "fa" ? "rtl" : "ltr"} lang={locale} key={locale} spacing={1}>
          <TextField id={`designer-product-name-${locale}`} label={t("name")} value={form.translations[locale].name}
            disabled={disabled} required={locale === "fa"} error={failed(`translations.${locale}.name`)}
            helperText={failed(`translations.${locale}.name`) && t("invalidField")}
            onChange={event => patch({ translations: { ...form.translations, [locale]: { ...form.translations[locale], name: event.target.value } } })} />
          <Typography id={`designer-product-description-${locale}`}>{t("productDescription")}{locale === "fa" && " *"}</Typography>
          <RichTextEditor value={form.translations[locale].description} disabled={disabled} required={locale === "fa"} minHeight={100} outlined textOnly immediateUpdates
            labelledBy={`designer-product-description-${locale}`} describedBy={failed(`translations.${locale}.description`) ? `designer-description-error-${locale}` : undefined}
            onChange={description => patch({ translations: { ...form.translations, [locale]: { ...form.translations[locale], description } } })} />
          {failed(`translations.${locale}.description`) && <Typography color="error" id={`designer-description-error-${locale}`}>{t("invalidField")}</Typography>}
        </Stack>
        ))}
        <ProductAttributeFields state={attributeState} saved={product?.attributes} changes={form.attributes} errors={errors}
          disabled={disabled} onChange={values => patch({ attributes: values })} />
      </Stack>}
      {!locked && step === last && <Stack spacing={1}>
        <Typography>{t("productType")} — {form.product_type || t("none")}</Typography>
        <Typography>{t("designVersion")} — {chosenVersion?.original_name ?? t("none")}</Typography>
        <Typography>{t("productFields.model_ids")} — {models.filter(model => form.model_ids.includes(model.id)).map(model => model.name).join("، ") || t("none")}</Typography>
        <Typography>{pricing("factor")} — {format.number((form.design_factor ?? 100) / 100)}</Typography>
        {legacy.length > 0 && <Typography>{t("productFields.share_toman")} — {form.share_toman === null ? t("none") : format.number(form.share_toman)}</Typography>}
        {(["fa", "en"] as const).map(locale => <Typography key={locale}>{t(`languages.${locale}`)} — {form.translations[locale].name || t("none")}</Typography>)}
        {product?.review_status === "approved" && !onlyMembership && <Alert severity="info">{t("approvedEditNotice")}</Alert>}
      </Stack>}
      {(at(4) || step === last) && <ProductTaxonomyFields selection={form} onChange={patch} errors={errors} disabled={Boolean(busy || uploading)} />}
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button onClick={goBack} disabled={Boolean(busy || uploading)}>{t("backToProducts")}</Button>
        {!locked && <>
          {step > 0 && <Button onClick={() => setStep(value => value - 1)} disabled={disabled}>{t("previousStep")}</Button>}
          <Button onClick={() => void runSubmit(() => save(false))} loading={busy === "save"} disabled={!policy || disabled || pendingAttributes}>{t(product?.review_status === "approved" ? "save" : "saveProductDraft")}</Button>
          {step < last && <Button variant="contained" onClick={() => setStep(value => value + 1)}
            disabled={!policy || disabled || loading}>{t("nextStep")}</Button>}
          {step === last && product?.review_status !== "approved" && <Button variant="contained" onClick={() => void runSubmit(() => save(true))}
            loading={busy === "submit"} disabled={!policy || disabled || pendingAttributes}>{t("sendToReview")}</Button>}
        </>}
        {locked && <Button onClick={() => void runSubmit(() => save(false))} loading={busy === "save"} disabled={!onlyMembership || Boolean(busy)}>
          {taxonomy("pendingMembershipSave")}
        </Button>}
      </Stack>
    </Stack>
  );
}
