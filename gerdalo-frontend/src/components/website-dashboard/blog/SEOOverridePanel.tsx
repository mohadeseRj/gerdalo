"use client";

import React, { useState, useEffect, useImperativeHandle, forwardRef, useCallback } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Button from "@mui/material/Button";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import Alert from "@mui/material/Alert";
import { seoAdminService } from "@/services/seoAdminService";
import { ApiError } from "@/lib/api-client";
import type { SEOOverrideUpdate } from "@/types/seo";
import { SEOHelperChecklist } from "./SEOHelperChecklist";
import { useTranslations } from "next-intl";

export type SEOOverridePanelHandle = {
  save: () => Promise<boolean>;
  isDirty: () => boolean;
};

interface SEOOverridePanelProps {
  entityType: "blog_post" | "blog_category";
  entityId: number;
  locale: string;
  onSnack: (message: string, severity: "success" | "error") => void;
  helperTitle?: string;
  helperContent?: string;
  onDirtyChange?: (dirty: boolean) => void;
  hideActions?: boolean;
}

const OG_FIELDS = ["og_title", "og_description", "og_image", "og_url"] as const;

type SeoFormState = Record<(typeof OG_FIELDS)[number], string> & {
  og_type: "" | "article" | "website";
  seoTitle: string;
  seoDescription: string;
  canonicalUrl: string;
  isIndexable: boolean;
  includeSitename: boolean;
};

const EMPTY_FORM: SeoFormState = {
  seoTitle: "",
  seoDescription: "",
  canonicalUrl: "",
  og_title: "",
  og_description: "",
  og_image: "",
  og_url: "",
  og_type: "",
  isIndexable: true,
  includeSitename: true,
};

export const SEOOverridePanel = forwardRef<SEOOverridePanelHandle, SEOOverridePanelProps>(function SEOOverridePanel(
  { entityType, entityId, locale, onSnack, helperTitle, helperContent, onDirtyChange, hideActions = false },
  ref,
) {
  const t = useTranslations("common.dashboard");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [followsPattern, setFollowsPattern] = useState(true);
  const [form, setForm] = useState<SeoFormState>(EMPTY_FORM);
  const [savedForm, setSavedForm] = useState<SeoFormState>(EMPTY_FORM);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const dirty =
    form.seoTitle !== savedForm.seoTitle ||
    form.seoDescription !== savedForm.seoDescription ||
    form.canonicalUrl !== savedForm.canonicalUrl ||
    OG_FIELDS.some(field => form[field] !== savedForm[field]) ||
    form.og_type !== savedForm.og_type ||
    form.isIndexable !== savedForm.isIndexable ||
    form.includeSitename !== savedForm.includeSitename;

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    seoAdminService
      .getOverride(locale, entityType, entityId)
      .then((res) => {
        if (cancelled) return;
        setFollowsPattern(res.follows_pattern);
        const next: SeoFormState = res.override
          ? {
              seoTitle: res.override.seo_title ?? "",
              seoDescription: res.override.seo_description ?? "",
              canonicalUrl: res.override.canonical_url ?? "",
              og_title: res.override.og_title ?? "",
              og_description: res.override.og_description ?? "",
              og_image: res.override.og_image ?? "",
              og_url: res.override.og_url ?? "",
              og_type: res.override.og_type ?? "",
              isIndexable: res.override.is_indexable,
              includeSitename: res.override.include_sitename,
            }
          : EMPTY_FORM;
        setForm(next);
        setSavedForm(next);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : t("seo.errors.load"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, entityType, entityId, t]);

  const buildPayload = useCallback((): SEOOverrideUpdate => {
    return {
      seo_title: form.seoTitle.trim() || null,
      seo_description: form.seoDescription.trim() || null,
      canonical_url: form.canonicalUrl.trim() || null,
      is_indexable: form.isIndexable,
      include_sitename: form.includeSitename,
      ...(entityType === "blog_post" && {
        og_title: form.og_title.trim() || null,
        og_description: form.og_description.trim() || null,
        og_image: form.og_image.trim() || null,
        og_url: form.og_url.trim() || null,
        og_type: form.og_type || null,
      }),
    };
  }, [entityType, form]);

  const save = useCallback(async (): Promise<boolean> => {
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      await seoAdminService.upsertOverride(locale, entityType, entityId, buildPayload());
      setFollowsPattern(false);
      setSavedForm(form);
      onSnack(t("seo.overrideSaved"), "success");
      return true;
    } catch (err) {
      if (err instanceof ApiError) setFieldErrors(err.errors ?? {});
      setError(err instanceof ApiError ? err.message : t("common.saveFailed"));
      onSnack(err instanceof ApiError ? err.message : t("common.saveFailed"), "error");
      return false;
    } finally {
      setSaving(false);
    }
  }, [buildPayload, entityId, entityType, form, locale, onSnack, t]);

  useImperativeHandle(
    ref,
    () => ({
      save,
      isDirty: () => dirty,
    }),
    [save, dirty],
  );

  const handleRevertToPattern = async () => {
    setDeleting(true);
    setError(null);
    try {
      await seoAdminService.deleteOverride(locale, entityType, entityId);
      setFollowsPattern(true);
      setForm(EMPTY_FORM);
      setSavedForm(EMPTY_FORM);
      onSnack(t("seo.revertedToPattern"), "success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("seo.errors.revert"));
      onSnack(err instanceof ApiError ? err.message : t("seo.errors.revert"), "error");
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Box sx={{ py: 2 }}>
        <Skeleton width="60%" height={32} sx={{ mb: 2 }} />
        <Skeleton variant="rectangular" height={200} sx={{ borderRadius: 1 }} />
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {error && (
        <Alert severity="error" sx={{ borderRadius: 1.5 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {followsPattern && (
        <Typography variant="body2" color="text.secondary" sx={{ mb: 0.5 }}>
          {t("seo.defaultPatternDescription")}
        </Typography>
      )}
      <TextField
        label={t("seo.title")}
        value={form.seoTitle}
        onChange={(e) => setForm((prev) => ({ ...prev, seoTitle: e.target.value }))}
        fullWidth
        size="small"
        placeholder={t("seo.overrideTitlePlaceholder")}
      />
      <TextField
        label={t("seo.metaDescription")}
        value={form.seoDescription}
        onChange={(e) => setForm((prev) => ({ ...prev, seoDescription: e.target.value }))}
        fullWidth
        size="small"
        multiline
        rows={5}
        minRows={5}
      />
      <SEOHelperChecklist seoTitle={form.seoTitle} metaDescription={form.seoDescription} pageTitle={helperTitle} content={helperContent} />
      <TextField
        label={t("seo.canonicalUrl")}
        value={form.canonicalUrl}
        onChange={(e) => setForm((prev) => ({ ...prev, canonicalUrl: e.target.value }))}
        fullWidth
        size="small"
        placeholder={t("common.optional")}
      />
      {entityType === "blog_post" && (
        <>
          {OG_FIELDS.map(field => (
            <TextField key={field} size="small" fullWidth label={t(`seo.${field}`)} value={form[field]}
              error={!!fieldErrors[field]?.length} helperText={fieldErrors[field]?.[0]}
              onChange={event => setForm(previous => ({ ...previous, [field]: event.target.value }))} />
          ))}
          <TextField select size="small" label={t("seo.og_type")} value={form.og_type}
            error={!!fieldErrors.og_type?.length} helperText={fieldErrors.og_type?.[0]}
            onChange={event => setForm(previous => ({ ...previous, og_type: event.target.value as SeoFormState["og_type"] }))}>
            <MenuItem value="">{t("common.optional")}</MenuItem>
            <MenuItem value="article">{t("seo.ogArticle")}</MenuItem>
            <MenuItem value="website">{t("seo.ogWebsite")}</MenuItem>
          </TextField>
        </>
      )}
      <FormControlLabel
        control={<Switch checked={form.isIndexable} onChange={(e) => setForm((prev) => ({ ...prev, isIndexable: e.target.checked }))} color="primary" />}
        label={t("seo.indexable")}
      />
      <FormControlLabel
        control={
          <Switch checked={form.includeSitename} onChange={(e) => setForm((prev) => ({ ...prev, includeSitename: e.target.checked }))} color="primary" />
        }
        label={t("seo.includeSitename")}
      />
      {!hideActions ? (
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 1 }}>
          <Button
            variant="contained"
            size="small"
            disabled={saving || !dirty}
            startIcon={saving ? <CircularProgress size={14} color="inherit" /> : undefined}
            onClick={() => {
              void save();
            }}
            disableElevation
            sx={{ textTransform: "none", borderRadius: 1.5 }}
          >
            {saving ? t("common.saving") : t("seo.saveOverride")}
          </Button>
          <Button
            variant="outlined"
            size="small"
            color="secondary"
            disabled={deleting || followsPattern}
            onClick={handleRevertToPattern}
            sx={{ textTransform: "none", borderRadius: 1.5 }}
            title={followsPattern ? t("seo.noOverrideToClear") : t("seo.removeOverrideTitle")}
          >
            {deleting ? t("common.clearing") : t("seo.clearOverride")}
          </Button>
        </Box>
      ) : (
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap", mt: 1 }}>
          <Button
            variant="outlined"
            size="small"
            color="secondary"
            disabled={deleting || followsPattern}
            onClick={handleRevertToPattern}
            sx={{ textTransform: "none", borderRadius: 1.5 }}
            title={followsPattern ? t("seo.noOverrideToClear") : t("seo.removeOverrideTitle")}
          >
            {deleting ? t("common.clearing") : t("seo.clearOverride")}
          </Button>
        </Box>
      )}
    </Box>
  );
});
