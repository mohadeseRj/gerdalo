"use client";

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Snackbar from "@mui/material/Snackbar";
import Skeleton from "@mui/material/Skeleton";
import Divider from "@mui/material/Divider";
import IconButton from "@mui/material/IconButton";
import Collapse from "@mui/material/Collapse";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { useLocale, useTranslations } from "next-intl";
import { pageService } from "@/services/pageService";
import { ApiError } from "@/lib/api-client";
import type { Page } from "@/types/page";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SaveIcon from "@mui/icons-material/Save";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import BlogRichTextEditor from "../blog/BlogRichTextEditor";

interface WebsitePageEditProps {
  id: number;
}

/** Public URL for a page slug (legacy helper; no public CMS pages remain). */
function getPublicPageUrl(_slug: string): string | null {
  return null;
}

function SidebarSection({
  title,
  children,
  defaultOpen = true,
}: {
  title: string;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Box sx={{ borderBottom: "1px solid", borderColor: "divider" }}>
      <Box
        className="wd-sidebar-section-header"
        onClick={() => setOpen((o) => !o)}
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: 2.5,
          py: 1.75,
          cursor: "pointer",
          userSelect: "none",
          "&:hover": { bgcolor: "action.hover" },
        }}
      >
        <Typography
          variant="caption"
          sx={{
            fontWeight: 700,
            textTransform: "uppercase",
            letterSpacing: "0.07em",
            color: "text.secondary",
            fontSize: "0.7rem",
          }}
        >
          {title}
        </Typography>
        <ExpandMoreIcon
          sx={{
            fontSize: "1rem",
            color: "text.disabled",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.2s",
          }}
        />
      </Box>
      <Collapse in={open}>
        <Box sx={{ px: 2.5, pb: 2.5 }}>{children}</Box>
      </Collapse>
    </Box>
  );
}

export default function WebsitePageEdit({ id }: WebsitePageEditProps) {
  const interfaceText = useTranslations("panel.interfaceLabels");
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<{
    open: boolean;
    message: string;
    severity: "success" | "error" | "info";
  }>({ open: false, message: "", severity: "success" });

  const [page, setPage] = useState<Page | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [body, setBody] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoDeleting, setPhotoDeleting] = useState(false);
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    pageService
      .getById(locale, id)
      .then((res) => {
        if (!cancelled && res.data) {
          const p = res.data;
          setPage(p);
          setTitle(p.title);
          setDescription(p.description ?? "");
          setBody(p.body ?? "");
        }
      })
      .catch((err) => {
        if (!cancelled)
          setError(err instanceof ApiError ? err.message : t("pages.edit.errors.load"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, id, t]);

  const hasChanges =
    page &&
    (title !== page.title ||
      description !== (page.description ?? "") ||
      body !== (page.body ?? ""));

  const handleSave = async () => {
    if (!page) return;
    setSaving(true);
    setError(null);
    try {
      const payload: {
        title?: string;
        description?: string;
        body?: string;
      } = {};
      if (title !== page.title) payload.title = title;
      if (description !== (page.description ?? "")) payload.description = description;
      if (body !== (page.body ?? "")) payload.body = body;

      if (Object.keys(payload).length === 0) {
        setSnack({ open: true, message: t("common.noChangesToSave"), severity: "info" });
        setSaving(false);
        return;
      }

      const response = await pageService.update(locale, id, payload);
      setPage(response.data);
      setSnack({ open: true, message: t("common.savedSuccessfully"), severity: "success" });
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : t("common.errors.save");
      setError(msg);
      setSnack({ open: true, message: msg, severity: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !page) return;
    if (!file.type.startsWith("image/")) {
      setSnack({ open: true, message: t("pages.edit.image.invalidFile"), severity: "error" });
      return;
    }
    setPhotoUploading(true);
    e.target.value = "";
    try {
      const res = await pageService.uploadPhoto(locale, id, file);
      setPage((prev) =>
        prev ? { ...prev, featured_image: res.data.photo } : null
      );
      setSnack({ open: true, message: t("pages.edit.image.uploaded"), severity: "success" });
    } catch (err) {
      setSnack({
        open: true,
        message: err instanceof ApiError ? err.message : t("pages.edit.image.errors.upload"),
        severity: "error",
      });
    } finally {
      setPhotoUploading(false);
    }
  };

  const handlePhotoRemove = async () => {
    if (!page?.featured_image) return;
    setPhotoDeleting(true);
    try {
      await pageService.deletePhoto(locale, id);
      setPage((prev) => (prev ? { ...prev, featured_image: null } : null));
      setSnack({ open: true, message: t("pages.edit.image.removed"), severity: "success" });
    } catch (err) {
      setSnack({
        open: true,
        message: err instanceof ApiError ? err.message : t("pages.edit.image.errors.remove"),
        severity: "error",
      });
    } finally {
      setPhotoDeleting(false);
    }
  };

  const viewUrl = page ? getPublicPageUrl(page.slug) : null;
  const bodyWordCount = body
    ? body
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .split(/\s+/)
        .filter(Boolean).length
    : 0;

  // Loading skeleton
  if (loading) {
    return (
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", lg: "row" },
          gap: 2.5,
          alignItems: "flex-start",
        }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box
            className="wd-card"
            sx={{
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              p: 3,
              mb: 2.5,
            }}
          >
            <Skeleton width="60%" height={40} sx={{ mb: 1.5 }} />
            <Skeleton width="35%" height={24} sx={{ mb: 3 }} />
            <Skeleton variant="rounded" height={400} />
          </Box>
        </Box>
        <Box sx={{ width: { lg: 300 }, flexShrink: 0 }}>
          <Box
            className="wd-card"
            sx={{
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              overflow: "hidden",
            }}
          >
            {[120, 100].map((h, i) => (
              <Box
                key={i}
                sx={{
                  p: 2.5,
                  borderBottom: i < 1 ? "1px solid" : "none",
                  borderColor: "divider",
                }}
              >
                <Skeleton width="40%" height={16} sx={{ mb: 1.5 }} />
                <Skeleton variant="rounded" height={h - 40} />
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    );
  }

  if (error && !page) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }} onClose={() => setError(null)}>
        {error}
      </Alert>
    );
  }

  if (!page) return null;

  return (
    <>
      {/* Top action bar */}
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 2,
          mb: 2.5,
          flexWrap: "wrap",
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0, flex: 1 }}>
          <Button
            component={Link}
            href={PageUrls.WebsiteDashboard.Pages}
            startIcon={<ArrowBackIcon sx={{ fontSize: "1rem !important" }} />}
            sx={{
              color: "text.secondary",
              textTransform: "none",
              fontWeight: 500,
              fontSize: "0.8125rem",
              px: 1.5,
              py: 0.75,
              borderRadius: 1.5,
              flexShrink: 0,
              "&:hover": { bgcolor: "action.hover", color: "text.primary" },
            }}
          >
            {t("pages.title")}
          </Button>
          <Typography
            variant="body2"
            sx={{ color: "text.disabled", fontSize: "0.8rem" }}
          >
            /
          </Typography>
          <Typography
            variant="body2"
            sx={{
              fontWeight: 500,
              color: "text.primary",
              fontSize: "0.875rem",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {page.title}
          </Typography>
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexShrink: 0 }}>
          {viewUrl && (
            <IconButton
              component={Link}
              href={viewUrl}
              target="_blank"
              rel={interfaceText("linkRelation")}
              aria-label={t("common.viewOnSite")}
              size="small"
              sx={{
                color: "text.secondary",
                borderRadius: 1.5,
                "&:hover": { color: "primary.main", bgcolor: "action.hover" },
              }}
            >
              <OpenInNewIcon sx={{ fontSize: "1.1rem" }} />
            </IconButton>
          )}
          <Button
            variant="contained"
            disabled={saving || !hasChanges}
            startIcon={
              saving ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <SaveIcon sx={{ fontSize: "1rem !important" }} />
              )
            }
            onClick={handleSave}
            disableElevation
            sx={{
              textTransform: "none",
              fontWeight: 600,
              fontSize: "0.8125rem",
              px: 2,
              py: 0.75,
              borderRadius: 1.5,
              minWidth: 110,
            }}
          >
            {saving ? t("common.saving") : t("common.save")}
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert
          severity="error"
          sx={{ mb: 2, borderRadius: 1.5 }}
          onClose={() => setError(null)}
        >
          {error}
        </Alert>
      )}

      {/* Two-column layout */}
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", lg: "row" },
          gap: 2.5,
          alignItems: "flex-start",
        }}
      >
        {/* Main content */}
        <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
          {/* Title & meta */}
          <Box
            className="wd-card"
            sx={{
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              p: { xs: 2.5, sm: 3 },
            }}
          >
            <Box
              component="input"
              value={title}
              onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                setTitle(e.target.value)
              }
              placeholder={t("pages.edit.titlePlaceholder")}
              maxLength={255}
              sx={{
                width: "100%",
                border: "none",
                outline: "none",
                background: "transparent",
                fontSize: { xs: "1.5rem", sm: "1.75rem" },
                fontWeight: 700,
                color: "text.primary",
                letterSpacing: "-0.02em",
                lineHeight: 1.25,
                mb: 1.5,
                p: 0,
                display: "block",
                fontFamily: "inherit",
                "&::placeholder": { color: "text.disabled" },
              }}
            />

            <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1.5, alignItems: "center" }}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  gap: 0.75,
                  flex: 1,
                  minWidth: 200,
                }}
              >
                <Typography
                  variant="caption"
                  sx={{
                    color: "text.disabled",
                    fontWeight: 600,
                    flexShrink: 0,
                    fontSize: "0.75rem",
                  }}
                >
                  {t("common.slug")}
                </Typography>
                <Typography
                  variant="body2"
                  className="wd-slug"
                  sx={{
                    fontSize: "0.8125rem",
                    color: "text.secondary",
                    fontFamily: "monospace",
                  }}
                >
                  {page.slug}
                </Typography>
              </Box>
              <Typography
                variant="caption"
                sx={{ color: "text.disabled", fontSize: "0.75rem", flexShrink: 0 }}
              >
                {t("common.characterCount", { count: title.length, max: 255 })}
              </Typography>
            </Box>

            <Divider sx={{ my: 2 }} />

            <TextField
              placeholder={t("pages.edit.descriptionPlaceholder")}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              multiline
              rows={3}
              fullWidth
              variant="outlined"
              size="small"
              label={t("pages.edit.description")}
              inputProps={{ maxLength: 500 }}
              helperText={`${description.length}/500`}
              sx={{
                "& .MuiOutlinedInput-root": {
                  borderRadius: 1.5,
                  fontSize: "0.875rem",
                  "& fieldset": { borderColor: "divider" },
                },
              }}
            />
          </Box>

          {/* Body editor */}
          <Box
            className="wd-card"
            sx={{
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                px: 3,
                py: 2,
                borderBottom: "1px solid",
                borderColor: "divider",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.07em",
                  color: "text.secondary",
                  fontSize: "0.7rem",
                }}
              >
                {t("pages.edit.content")}
              </Typography>
              <Typography
                variant="caption"
                sx={{ color: "text.disabled", fontSize: "0.7rem" }}
              >
                {t("pages.edit.readingStats", {
                  words: bodyWordCount,
                  minutes: Math.max(1, Math.ceil(bodyWordCount / 200)),
                })}
              </Typography>
            </Box>
            <Box sx={{ p: 0 }}>
              <BlogRichTextEditor
                key={id}
                value={body}
                onChange={setBody}
                placeholder={t("pages.edit.bodyPlaceholder")}
                minHeight={480}
              />
            </Box>
          </Box>
        </Box>

        {/* Sidebar */}
        <Box
          className="wd-card"
          sx={{
            width: { lg: 292 },
            flexShrink: 0,
            bgcolor: "background.paper",
            border: "1px solid",
            borderColor: "divider",
            borderRadius: 2,
            overflow: "hidden",
            position: { lg: "sticky" },
            top: { lg: 90 },
          }}
        >
          <SidebarSection title={t("pages.edit.pageSection")}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              <Typography
                variant="caption"
                sx={{ color: "text.disabled", fontWeight: 600, fontSize: "0.75rem" }}
              >
                {t("common.slug")}
              </Typography>
              <Typography
                variant="body2"
                className="wd-slug"
                sx={{
                  fontFamily: "monospace",
                  fontSize: "0.8125rem",
                  color: "text.secondary",
                }}
              >
                {page.slug}
              </Typography>
              {viewUrl && (
                <Button
                  component={Link}
                  href={viewUrl}
                  target="_blank"
                  rel={interfaceText("linkRelation")}
                  size="small"
                  startIcon={<OpenInNewIcon sx={{ fontSize: "1rem !important" }} />}
                  sx={{
                    textTransform: "none",
                    borderRadius: 1.5,
                    fontSize: "0.8125rem",
                    alignSelf: "flex-start",
                  }}
                >
                  {t("common.viewOnSite")}
                </Button>
              )}
            </Box>
          </SidebarSection>

          <SidebarSection title={t("pages.edit.image.featured")}>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoUpload}
              style={{ display: "none" }}
              aria-hidden
            />
            {page.featured_image ? (
              <Box>
                <Box
                  component="img"
                  src={page.featured_image.url}
                  alt={t("pages.edit.image.featuredAlt")}
                  sx={{
                    width: "100%",
                    height: 150,
                    objectFit: "cover",
                    borderRadius: 1.5,
                    border: "1px solid",
                    borderColor: "divider",
                    mb: 1.5,
                    display: "block",
                  }}
                />
                <Typography
                  variant="caption"
                  sx={{ color: "text.disabled", display: "block", mb: 1.5 }}
                >
                  {t("pages.edit.image.metadata", {
                    width: page.featured_image.width,
                    height: page.featured_image.height,
                    size: (page.featured_image.size_kb ?? 0).toFixed(1),
                  })}
                </Typography>
                <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    startIcon={
                      photoUploading ? (
                        <CircularProgress size={12} />
                      ) : (
                        <AddPhotoAlternateIcon sx={{ fontSize: "1rem !important" }} />
                      )
                    }
                    disabled={photoUploading}
                    onClick={() => fileInputRef.current?.click()}
                    sx={{
                      borderRadius: 1.5,
                      textTransform: "none",
                      fontSize: "0.75rem",
                      minWidth: 0,
                      px: 1.5,
                      gap: 0.75,
                      "& .MuiButton-startIcon": { m: 0, mx: 0, marginInline: 0 },
                    }}
                  >
                    {t("pages.edit.image.replace")}
                  </Button>
                  <Button
                    size="small"
                    color="error"
                    variant="text"
                    startIcon={
                      photoDeleting ? (
                        <CircularProgress size={12} />
                      ) : (
                        <DeleteOutlineIcon sx={{ fontSize: "1rem !important" }} />
                      )
                    }
                    disabled={photoDeleting}
                    onClick={handlePhotoRemove}
                    sx={{
                      borderRadius: 1.5,
                      textTransform: "none",
                      fontSize: "0.75rem",
                      minWidth: 0,
                      px: 1,
                      gap: 0.75,
                      "& .MuiButton-startIcon": { m: 0, mx: 0, marginInline: 0 },
                    }}
                  >
                    {t("common.remove")}
                  </Button>
                </Box>
              </Box>
            ) : (
              <Box
                className="wd-featured-image-zone"
                onClick={() => !photoUploading && fileInputRef.current?.click()}
                sx={{
                  border: "1.5px dashed",
                  borderColor: "divider",
                  borderRadius: 1.5,
                  py: 3,
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 1,
                  cursor: "pointer",
                  transition: "all 0.2s",
                  "&:hover": {
                    borderColor: "primary.main",
                    bgcolor: "action.hover",
                  },
                }}
              >
                {photoUploading ? (
                  <CircularProgress size={24} />
                ) : (
                  <AddPhotoAlternateIcon
                    sx={{ color: "text.disabled", fontSize: "2rem" }}
                  />
                )}
                <Typography
                  variant="caption"
                  sx={{
                    color: "text.secondary",
                    fontSize: "0.75rem",
                    textAlign: "center",
                  }}
                >
                  {photoUploading
                    ? t("pages.edit.image.uploading")
                    : t("pages.edit.image.clickToUpload")}
                </Typography>
              </Box>
            )}
          </SidebarSection>

          {hasChanges && (
            <Box
              className="wd-warning-banner"
              sx={{
                px: 2.5,
                py: 1.5,
                bgcolor: "warning.50",
                borderTop: "1px solid",
                borderColor: "warning.100",
              }}
            >
              <Typography
                variant="caption"
                sx={{ color: "warning.dark", fontWeight: 500, fontSize: "0.75rem" }}
              >
                {t("common.unsavedChanges")}
              </Typography>
            </Box>
          )}
        </Box>
      </Box>

      <Snackbar
        open={snack.open}
        autoHideDuration={4000}
        onClose={() => setSnack((p) => ({ ...p, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() => setSnack((p) => ({ ...p, open: false }))}
          severity={snack.severity}
          sx={{ borderRadius: 1.5 }}
        >
          {snack.message}
        </Alert>
      </Snackbar>
    </>
  );
}
