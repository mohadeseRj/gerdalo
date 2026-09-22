"use client";

import React, { useState, useEffect, useImperativeHandle, forwardRef, useCallback } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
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

type SeoFormState = {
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

  const dirty =
    form.seoTitle !== savedForm.seoTitle ||
    form.seoDescription !== savedForm.seoDescription ||
    form.canonicalUrl !== savedForm.canonicalUrl ||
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
    };
  }, [form]);

  const save = useCallback(async (): Promise<boolean> => {
    setSaving(true);
    setError(null);
    try {
      await seoAdminService.upsertOverride(locale, entityType, entityId, buildPayload());
      setFollowsPattern(false);
      setSavedForm(form);
      onSnack(t("seo.overrideSaved"), "success");
      return true;
    } catch (err) {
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
