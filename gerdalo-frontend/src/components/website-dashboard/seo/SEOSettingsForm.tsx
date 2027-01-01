"use client";

import React, { useState, useEffect, useRef } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Grid from "@mui/material/Grid";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import { useLocale, useTranslations } from "next-intl";
import { seoAdminService } from "@/services/seoAdminService";
import { ApiError } from "@/lib/api-client";
import type { SitenamePosition, TextDirection } from "@/types/seo";
import { resolveFaviconSrc } from "@/lib/branding";
import SaveIcon from "@mui/icons-material/Save";
import SettingsSuggestOutlinedIcon from "@mui/icons-material/SettingsSuggestOutlined";
import TitleIcon from "@mui/icons-material/Title";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";

const POSITION_OPTIONS: { value: SitenamePosition; labelKey: "none" | "beginning" | "endDefault" }[] = [
  { value: "no", labelKey: "none" },
  { value: "beginning", labelKey: "beginning" },
  { value: "end", labelKey: "endDefault" },
];

function buildExampleTitle(
  sitename: string,
  separator: string,
  position: SitenamePosition,
  pageTitle: string,
  sitenameFallback: string,
): string {
  const sep = (separator && separator.trim()) || "|";
  const site = sitename.trim() || sitenameFallback;
  if (position === "no") return pageTitle;
  if (position === "beginning") return `${site} ${sep} ${pageTitle}`;
  return `${pageTitle} ${sep} ${site}`;
}

export default function SEOSettingsForm() {
  const interfaceText = useTranslations("panel.interfaceLabels");
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<"success" | "error" | null>(null);
  const [sitename, setSitename] = useState("");
  const [siteDescription, setSiteDescription] = useState("");
  const [sitenameSeparator, setSitenameSeparator] = useState("|");
  const [sitenamePosition, setSitenamePosition] = useState<SitenamePosition>("end");
  const [defaultIndexable, setDefaultIndexable] = useState(true);
  const [robotsTxt, setRobotsTxt] = useState("");
  const [faviconUrl, setFaviconUrl] = useState<string | null>(null);
  const [textDirection, setTextDirection] = useState<TextDirection>("rtl");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    seoAdminService
      .getSettings(locale)
      .then((s) => {
        if (!cancelled) {
          setSitename(s.sitename ?? "");
          setSiteDescription(s.site_description ?? "");
          setSitenameSeparator(s.sitename_separator ?? "|");
          setSitenamePosition((s.sitename_position as SitenamePosition) ?? "end");
          setDefaultIndexable(s.default_indexable ?? true);
          setRobotsTxt(s.robots_txt ?? "");
          setFaviconUrl(s.favicon?.url ?? null);
          setTextDirection((s.text_direction as TextDirection) ?? "rtl");
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : t("errors.loadSettings"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, t]);

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    setSnack(null);
    try {
      await seoAdminService.updateSettings(locale, {
        sitename: sitename.trim(),
        site_description: siteDescription.trim() || undefined,
        sitename_separator: sitenameSeparator.trim() || "|",
        sitename_position: sitenamePosition,
        default_indexable: defaultIndexable,
        robots_txt: robotsTxt,
        text_direction: textDirection,
      });
      setSnack("success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.saveFailed"));
      setSnack("error");
    } finally {
      setSaving(false);
    }
  };

  const handleFaviconSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const result = await seoAdminService.uploadFavicon(locale, file);
      setFaviconUrl(result.favicon?.url ?? null);
      setSnack("success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.faviconUploadFailed"));
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleRemoveFavicon = async () => {
    setUploading(true);
    setError(null);
    try {
      await seoAdminService.deleteFavicon(locale);
      setFaviconUrl(null);
      setSnack("success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.removeFaviconFailed"));
    } finally {
      setUploading(false);
    }
  };

  const examplePageTitle = t("seo.settings.examplePageTitle");
  const exampleTitle = buildExampleTitle(
    sitename,
    sitenameSeparator,
    sitenamePosition,
    examplePageTitle,
    t("seo.settings.sitenameFallback"),
  );

  if (loading) {
    return (
      <Box sx={{ width: "100%" }}>
        <Box
          className="wd-card"
          sx={{
            borderRadius: 3,
            overflow: "hidden",
            boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
            border: "1px solid",
            borderColor: "divider",
          }}>
          <Box sx={{ background: (theme) => theme.palette.mode === "dark" ? theme.palette.action.hover : "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)", px: 3, py: 3, borderBottom: "1px solid", borderColor: "divider" }}>
            <Skeleton width={220} height={32} sx={{ mb: 0.5 }} />
            <Skeleton width="70%" height={20} />
          </Box>
          <Box sx={{ p: 3 }}>
            <Skeleton width="40%" height={24} sx={{ mb: 2 }} />
            <Skeleton variant="rectangular" height={56} sx={{ borderRadius: 2, mb: 2 }} />
            <Skeleton variant="rectangular" height={56} sx={{ borderRadius: 2, mb: 2 }} />
            <Skeleton variant="rectangular" height={56} sx={{ borderRadius: 2 }} />
          </Box>
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ width: "100%" }}>
      {error && (
        <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {snack === "success" && (
        <Alert severity="success" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setSnack(null)}>
          {t("settings.saved")}
        </Alert>
      )}

      <Box
        className="wd-card"
        sx={{
          borderRadius: 3,
          overflow: "hidden",
          boxShadow: "0 4px 20px rgba(0,0,0,0.06)",
          border: "1px solid",
          borderColor: "divider",
          bgcolor: "background.paper",
        }}>
        <Box
          sx={{
            background: (theme) => theme.palette.mode === "dark" ? theme.palette.action.hover : "linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)",
            px: { xs: 2.5, sm: 3 },
            py: 3,
            borderBottom: "1px solid",
            borderColor: "divider",
          }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, mb: 0.5 }}>
            <SettingsSuggestOutlinedIcon sx={{ fontSize: "1.5rem", color: "primary.main" }} />
            <Typography variant="h6" sx={{ fontWeight: 600, color: "text.primary" }}>
              {t("seo.settings.title")}
            </Typography>
          </Box>
          <Typography variant="body2" sx={{ color: "text.secondary", maxWidth: 720 }}>
            {t("seo.settings.description")}
          </Typography>
        </Box>

        <Grid container spacing={3} sx={{ p: { xs: 2.5, sm: 3 } }}>
          <Grid size={{ xs: 12, md: 7 }}>
            <Paper
              elevation={0}
              sx={{
                p: 3,
                borderRadius: 2,
                border: "1px solid",
                borderColor: "divider",
                bgcolor: "background.paper",
                mb: 3,
              }}>
              <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 2.5 }}>
                <TitleIcon sx={{ fontSize: "1.25rem", color: "primary.main" }} />
                <Typography variant="subtitle1" sx={{ fontWeight: 600, color: "text.primary" }}>
                  {t("seo.settings.titleFormat")}
                </Typography>
              </Box>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
                <TextField
                  label={t("seo.settings.sitename")}
                  value={sitename}
                  onChange={(e) => setSitename(e.target.value)}
                  fullWidth
                  size="small"
                  variant="outlined"
                  placeholder={t("settings.site.websiteNamePlaceholder")}
                  sx={{
                    "& .MuiInputBase-root": { fontSize: "0.875rem" },
                    "& .MuiOutlinedInput-root": { borderRadius: 2 },
                  }}
                />
                <TextField
                  label={t("settings.site.shortDescription")}
                  value={siteDescription}
                  onChange={(e) => setSiteDescription(e.target.value)}
                  fullWidth
                  size="small"
                  multiline
                  rows={3}
                  placeholder={t("settings.site.shortDescriptionPlaceholder")}
                  helperText={t("settings.site.shortDescriptionHelper")}
                  sx={{
                    "& .MuiInputBase-root": { fontSize: "0.875rem" },
                    "& .MuiOutlinedInput-root": { borderRadius: 2 },
                  }}
                />
                <TextField
                  label={t("seo.settings.separator")}
                  value={sitenameSeparator}
                  onChange={(e) => setSitenameSeparator(e.target.value)}
                  fullWidth
                  size="small"
                  variant="outlined"
                  placeholder={interfaceText("titleSeparator")}
                  helperText={t("seo.settings.separatorHelper")}
                  sx={{
                    "& .MuiInputBase-root": { fontSize: "0.875rem" },
                    "& .MuiOutlinedInput-root": { borderRadius: 2 },
                  }}
                />
                <FormControl fullWidth size="small">
                  <InputLabel id="seo-settings-position-label">{t("seo.settings.location")}</InputLabel>
                  <Select
                    labelId="seo-settings-position-label"
                    value={sitenamePosition}
                    label={t("seo.settings.location")}
                    onChange={(e) => setSitenamePosition(e.target.value as SitenamePosition)}
                    sx={{
                      fontSize: "0.875rem",
                      "& .MuiOutlinedInput-notchedOutline": { borderRadius: 2 },
                    }}>
                    {POSITION_OPTIONS.map((opt) => (
                      <MenuItem key={opt.value} value={opt.value} sx={{ fontSize: "0.875rem" }}>
                        {t(`settings.position.${opt.labelKey}`)}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
                <FormControlLabel
                  control={
                    <Switch
                      checked={defaultIndexable}
                      onChange={(e) => setDefaultIndexable(e.target.checked)}
                    />
                  }
                  label={
                    defaultIndexable
                      ? t("settings.site.allowIndexing")
                      : t("settings.site.discourageIndexing")
                  }
                />
                <FormControlLabel
                  control={
                    <Switch
                      checked={textDirection === "rtl"}
                      onChange={(e) => setTextDirection(e.target.checked ? "rtl" : "ltr")}
                    />
                  }
                  label={t("settings.appearance.rtlTitle")}
                />
              </Box>
            </Paper>

            <Paper
              elevation={0}
              sx={{
                p: 3,
                borderRadius: 2,
                border: "1px solid",
                borderColor: "divider",
                bgcolor: "background.paper",
              }}>
              <Typography variant="subtitle2" sx={{ mb: 1.5, fontWeight: 600 }}>
                {t("settings.site.favicon")}
              </Typography>
              <Box sx={{ display: "flex", alignItems: "center", gap: 2, mb: 3 }}>
                <Box
                  sx={{
                    width: 48,
                    height: 48,
                    borderRadius: 2,
                    border: "1px dashed",
                    borderColor: "divider",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    overflow: "hidden",
                    bgcolor: (theme) => theme.palette.mode === "dark" ? theme.palette.action.hover : theme.palette.grey[50],
                  }}>
                  <Box
                    component="img"
                    src={resolveFaviconSrc(faviconUrl)}
                    alt={t("settings.site.favicon")}
                    sx={{ width: 32, height: 32, objectFit: "contain" }}
                  />
                </Box>
                <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
                  <Button
                    variant="outlined"
                    size="small"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}>
                    {uploading ? t("actions.uploading") : t("settings.site.uploadFavicon")}
                  </Button>
                  {faviconUrl && (
                    <Button
                      variant="text"
                      size="small"
                      color="error"
                      startIcon={<DeleteOutlineIcon />}
                      disabled={uploading}
                      onClick={handleRemoveFavicon}>
                      {t("actions.remove")}
                    </Button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/x-icon,.ico"
                    hidden
                    onChange={handleFaviconSelect}
                  />
                </Box>
              </Box>

              <TextField
                label={interfaceText("robotsFile")}
                value={robotsTxt}
                onChange={(e) => setRobotsTxt(e.target.value)}
                fullWidth
                multiline
                minRows={8}
                placeholder={"User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml"}
                helperText={t("settings.site.robotsHelper")}
              />
            </Paper>

            <Button
              variant="contained"
              startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
              onClick={handleSave}
              disabled={saving}
              disableElevation
              sx={{
                mt: 3,
                textTransform: "none",
                fontWeight: 600,
                borderRadius: 2,
                px: 2.5,
                py: 1.25,
                boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                "&:hover": { boxShadow: "0 4px 12px rgba(0,0,0,0.15)" },
              }}>
              {saving ? t("actions.saving") : t("settings.site.save")}
            </Button>
          </Grid>

          <Grid size={{ xs: 12, md: 5 }}>
            <Paper
              elevation={0}
              sx={{
                p: 3,
                borderRadius: 2,
                border: "1px solid",
                borderColor: "divider",
                bgcolor: (theme) => theme.palette.mode === "dark" ? theme.palette.action.hover : theme.palette.grey[50],
                height: "100%",
              }}>
              <Typography
                variant="caption"
                sx={{
                  fontSize: "0.7rem",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.08em",
                  color: "text.secondary",
                  display: "block",
                  mb: 1.5,
                }}>
                {t("seo.settings.preview")}
              </Typography>
              <Typography variant="body2" sx={{ color: "text.secondary", mb: 1.5 }}>
                {t("seo.settings.previewDescription")}
              </Typography>
              <Box
                sx={{
                  px: 2,
                  py: 1.5,
                  borderRadius: 2,
                  bgcolor: "background.paper",
                  border: "1px solid",
                  borderColor: "divider",
                  fontFamily: "inherit",
                  minHeight: 48,
                  display: "flex",
                  alignItems: "center",
                }}>
                <Typography
                  component="span"
                  sx={{
                    fontSize: "1rem",
                    fontWeight: 600,
                    color: "text.primary",
                    wordBreak: "break-word",
                  }}>
                  {exampleTitle || examplePageTitle}
                </Typography>
              </Box>
              <Typography variant="caption" sx={{ color: "text.disabled", display: "block", mt: 2 }}>
                {t("seo.settings.positionHelp")}
              </Typography>
            </Paper>
          </Grid>
        </Grid>
      </Box>
    </Box>
  );
}
