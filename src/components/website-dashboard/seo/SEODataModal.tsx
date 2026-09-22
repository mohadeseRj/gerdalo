"use client";

import React, { useState, useEffect } from "react";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";
import Chip from "@mui/material/Chip";
import InputAdornment from "@mui/material/InputAdornment";
import CloseIcon from "@mui/icons-material/Close";
import type { SEOStaticPage, SEOPattern, SEOStaticPageUpdate, SEOPatternUpdate } from "@/types/seo";
import { seoAdminService } from "@/services/seoAdminService";
import { ApiError } from "@/lib/api-client";
import { useTranslations } from "next-intl";

const TITLE_PLACEHOLDER = "{title}";

type ModalMode = { type: "static"; slug: string } | { type: "pattern"; patternType: "blog_category" | "blog_post" };

interface SEODataModalProps {
  open: boolean;
  onClose: () => void;
  mode: ModalMode | null;
  locale: string;
  onSaved: () => void;
}

export function SEODataModal({ open, onClose, mode, locale, onSaved }: SEODataModalProps) {
  const t = useTranslations("common.dashboard");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [seoTitle, setSeoTitle] = useState("");
  const [seoDescription, setSeoDescription] = useState("");
  const [canonicalUrl, setCanonicalUrl] = useState("");
  const [isIndexable, setIsIndexable] = useState(true);
  const [includeSitename, setIncludeSitename] = useState(true);

  const titleInputRef = React.useRef<HTMLInputElement>(null);

  const isPattern = mode?.type === "pattern";

  useEffect(() => {
    if (!open || !mode) return;
    setLoading(true);
    setError(null);
    const load = async () => {
      try {
        if (mode.type === "static") {
          const page = await seoAdminService.getPage(locale, mode.slug);
          setSeoTitle(page.seo_title ?? "");
          setSeoDescription(page.seo_description ?? "");
          setCanonicalUrl(page.canonical_url ?? "");
          setIsIndexable(page.is_indexable);
          setIncludeSitename(page.include_sitename);
        } else {
          const pattern = await seoAdminService.getPattern(locale, mode.patternType);
          setSeoTitle(pattern.seo_title_pattern ?? "");
          setSeoDescription(pattern.seo_description_pattern ?? "");
          setCanonicalUrl(pattern.canonical_url_pattern ?? "");
          setIsIndexable(pattern.is_indexable);
          setIncludeSitename(pattern.include_sitename);
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : t("errors.loadFailed"));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [open, mode, locale, t]);

  const handleInsertTitlePlaceholder = () => {
    const input = titleInputRef.current;
    if (!input) return;
    const start = input.selectionStart ?? 0;
    const end = input.selectionEnd ?? start;
    const before = seoTitle.slice(0, start);
    const after = seoTitle.slice(end);
    setSeoTitle(before + TITLE_PLACEHOLDER + after);
    setTimeout(() => {
      input.focus();
      const newPos = start + TITLE_PLACEHOLDER.length;
      input.setSelectionRange(newPos, newPos);
    }, 0);
  };

  const handleSave = async () => {
    if (!mode) return;
    setSaving(true);
    setError(null);
    try {
      if (mode.type === "static") {
        const payload: SEOStaticPageUpdate = {
          seo_title: seoTitle || undefined,
          seo_description: seoDescription || null,
          canonical_url: canonicalUrl || null,
          is_indexable: isIndexable,
          include_sitename: includeSitename,
        };
        await seoAdminService.updatePage(locale, mode.slug, payload);
      } else {
        const payload: SEOPatternUpdate = {
          seo_title_pattern: seoTitle || undefined,
          seo_description_pattern: seoDescription || null,
          canonical_url_pattern: canonicalUrl || null,
          is_indexable: isIndexable,
          include_sitename: includeSitename,
        };
        await seoAdminService.updatePattern(locale, mode.patternType, payload);
      }
      onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const titleLabel = isPattern ? t("seo.modal.titlePattern") : t("seo.fields.title");
  const displayName =
    !mode ? "" : mode.type === "static" ? mode.slug.replace(/-/g, " ") : mode.patternType.replace(/_/g, " ");

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="sm"
      fullWidth
      PaperProps={{
        sx: {
          borderRadius: 3,
          boxShadow: "0 24px 48px rgba(0,0,0,0.12), 0 12px 24px rgba(0,0,0,0.08)",
          overflow: "hidden",
        },
      }}>
      <DialogTitle
        component="h2"
        sx={{
          fontSize: "1rem",
          fontWeight: 600,
          py: 1.5,
          px: 2.5,
          borderBottom: "1px solid",
          borderColor: "divider",
          color: "text.primary",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
        }}>
        <span>{t("seo.modal.heading", { name: displayName })}</span>
        <IconButton
          aria-label={t("actions.close")}
          onClick={onClose}
          size="small"
          sx={{
            color: "text.secondary",
            "&:hover": { bgcolor: "action.hover", color: "text.primary" },
          }}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent sx={{ px: 2.5, py: 2, "&:first-of-type": { pt: 2 } }}>
        {loading ? (
          <Box sx={{ py: 5, display: "flex", justifyContent: "center", alignItems: "center" }}>
            <CircularProgress size={32} />
          </Box>
        ) : (
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {error && (
              <Typography color="error" variant="body2" sx={{ fontSize: "0.8125rem" }}>
                {error}
              </Typography>
            )}
            <TextField
              inputRef={titleInputRef}
              label={titleLabel}
              value={seoTitle}
              onChange={(e) => setSeoTitle(e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              placeholder={isPattern ? t("seo.modal.patternPlaceholder") : t("seo.modal.pageTitlePlaceholder")}
              sx={{ "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
              InputProps={
                isPattern
                  ? {
                      endAdornment: (
                        <InputAdornment position="end">
                          <Chip
                            size="small"
                            label={TITLE_PLACEHOLDER}
                            onClick={handleInsertTitlePlaceholder}
                            sx={{ cursor: "pointer", fontSize: "0.7rem" }}
                          />
                        </InputAdornment>
                      ),
                    }
                  : undefined
              }
            />
            <TextField
              label={t("seo.fields.metaDescription")}
              value={seoDescription}
              onChange={(e) => setSeoDescription(e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              multiline
              rows={5}
              minRows={5}
              placeholder={t("seo.modal.metaDescriptionPlaceholder")}
              sx={{ "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
            />
            <TextField
              label={t("seo.fields.canonicalUrl")}
              value={canonicalUrl}
              onChange={(e) => setCanonicalUrl(e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              placeholder={t("seo.modal.canonicalUrlPlaceholder")}
              sx={{ "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
            />
            <FormControlLabel
              control={<Switch checked={isIndexable} onChange={(e) => setIsIndexable(e.target.checked)} color="primary" />}
              label={<Typography variant="body2" sx={{ fontSize: "0.875rem" }}>{t("seo.modal.indexable")}</Typography>}
            />
            <FormControlLabel
              control={
                <Switch checked={includeSitename} onChange={(e) => setIncludeSitename(e.target.checked)} color="primary" />
              }
              label={<Typography variant="body2" sx={{ fontSize: "0.875rem" }}>{t("seo.modal.includeSitename")}</Typography>}
            />
          </Box>
        )}
      </DialogContent>
      {!loading && (
        <DialogActions
          sx={{
            px: 2.5,
            py: 1.5,
            gap: 1,
            borderTop: "1px solid",
            borderColor: "divider",
            bgcolor: "grey.50",
          }}>
          <Button size="small" onClick={onClose} sx={{ textTransform: "none", fontWeight: 500 }}>
            {t("actions.cancel")}
          </Button>
          <Button
            size="small"
            variant="contained"
            onClick={handleSave}
            disabled={saving}
            startIcon={saving ? <CircularProgress size={14} color="inherit" /> : undefined}
            sx={{ textTransform: "none", fontWeight: 600, px: 2 }}>
            {saving ? t("actions.saving") : t("actions.save")}
          </Button>
        </DialogActions>
      )}
    </Dialog>
  );
}
