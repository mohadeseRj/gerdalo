"use client";

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Skeleton from "@mui/material/Skeleton";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import TextField from "@mui/material/TextField";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MenuItem from "@mui/material/MenuItem";
import { useLocale, useTranslations } from "next-intl";
import { seoAdminService } from "@/services/seoAdminService";
import { ApiError } from "@/lib/api-client";
import { toStoredRedirectPath } from "@/lib/seo-redirects";
import type { SEORedirect, SEORedirectUpdate } from "@/types/seo";
import AddIcon from "@mui/icons-material/Add";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import CompareArrowsOutlinedIcon from "@mui/icons-material/CompareArrowsOutlined";
import CloseIcon from "@mui/icons-material/Close";
import DeleteConfirmDialog from "@/components/common/DeleteConfirmDialog";

const REDIRECT_CODES = [
  { value: 307, labelKey: "temporary" },
  { value: 308, labelKey: "permanent" },
] as const;

export default function SEORedirectsList() {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [redirects, setRedirects] = useState<SEORedirect[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SEORedirect | null>(null);
  const [saving, setSaving] = useState(false);
  const [oldUrl, setOldUrl] = useState("");
  const [newUrl, setNewUrl] = useState("");
  const [code, setCode] = useState<307 | 308>(308);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SEORedirect | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await seoAdminService.listRedirects(locale);
      setRedirects(list ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("errors.loadRedirects"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [locale, t]);

  const openCreate = () => {
    setEditing(null);
    setOldUrl("");
    setNewUrl("");
    setCode(308);
    setFormError(null);
    setDialogOpen(true);
  };

  const openEdit = (r: SEORedirect) => {
    setEditing(r);
    setOldUrl(r.old_url);
    setNewUrl(r.new_url);
    setCode((r.code === 307 ? 307 : 308) as 307 | 308);
    setFormError(null);
    setDialogOpen(true);
  };

  const handleSave = async () => {
    const old = toStoredRedirectPath(oldUrl);
    const trimmedNew = newUrl.trim();
    const newU = /^https?:\/\//i.test(trimmedNew) ? trimmedNew : toStoredRedirectPath(trimmedNew);
    if (!old || old === "/" || !newU) {
      setFormError(t("seo.redirects.urlsRequired"));
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      const payload: SEORedirectUpdate = { old_url: old, new_url: newU, code };
      if (editing) {
        await seoAdminService.updateRedirect(locale, editing.id, payload);
      } else {
        await seoAdminService.createRedirect(locale, payload);
      }
      load();
      setDialogOpen(false);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : t("errors.saveFailed"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await seoAdminService.deleteRedirect(locale, deleteTarget.id);
      load();
      setDeleteTarget(null);
    } catch {
      // keep dialog open on error
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Box
        className="wd-card"
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          overflow: "hidden",
        }}>
        <Box sx={{ px: { xs: 2, sm: 2.5 }, py: 2, borderBottom: "1px solid", borderColor: "divider" }}>
          <Skeleton width={140} height={36} sx={{ borderRadius: 1.5 }} />
        </Box>
        <TableContainer>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[t("seo.redirects.oldUrl"), t("seo.redirects.newUrl"), t("seo.redirects.code"), ""].map((label, i) => (
                  <TableCell
                    key={i}
                    sx={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.07em",
                      color: "text.secondary",
                      py: 1.25,
                      px: { xs: 2, sm: 2.5 },
                      borderBottom: "1px solid",
                      borderColor: "divider",
                      ...(i === 3 && { width: 100, textAlign: "right" }),
                    }}>
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {Array.from({ length: 4 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}><Skeleton width="40%" height={18} /></TableCell>
                  <TableCell sx={{ py: 1.75 }}><Skeleton width="50%" height={18} /></TableCell>
                  <TableCell sx={{ py: 1.75 }}><Skeleton width={36} height={18} /></TableCell>
                  <TableCell sx={{ py: 1.75 }} />
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }} onClose={() => setError(null)}>
        {error}
      </Alert>
    );
  }

  return (
    <>
      <Box
        className="wd-card"
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          overflow: "hidden",
        }}>
        <Box
          sx={{
            px: { xs: 2, sm: 2.5 },
            py: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            borderBottom: "1px solid",
            borderColor: "divider",
          }}>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={openCreate}
            disableElevation
            sx={{ textTransform: "none", borderRadius: 1.5, fontSize: "0.875rem" }}>
            {t("seo.redirects.add")}
          </Button>
        </Box>
        <TableContainer>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[t("seo.redirects.oldUrl"), t("seo.redirects.newUrl"), t("seo.redirects.code"), ""].map((label, i) => (
                  <TableCell
                    key={i}
                    sx={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.07em",
                      color: "text.secondary",
                      py: 1.25,
                      px: { xs: 2, sm: 2.5 },
                      borderBottom: "1px solid",
                      borderColor: "divider",
                      ...(i === 3 && { width: 100, textAlign: "right" }),
                    }}>
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {redirects.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} sx={{ py: 8, textAlign: "center" }}>
                    <CompareArrowsOutlinedIcon sx={{ fontSize: "2.5rem", color: "text.disabled", mb: 1.5 }} />
                    <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                      {t("seo.redirects.none")}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                redirects.map((r) => (
                  <TableRow
                    key={r.id}
                    sx={{
                      "&:last-child td": { borderBottom: 0 },
                      "&:hover": { bgcolor: "action.hover" },
                      transition: "background 0.15s",
                    }}>
                    <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                      <Typography sx={{ fontSize: "0.8125rem", fontFamily: "monospace", color: "text.primary" }}>
                        {r.old_url}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2 }}>
                      <Typography sx={{ fontSize: "0.8125rem", fontFamily: "monospace", color: "text.secondary" }}>
                        {r.new_url}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2 }}>
                      <Typography sx={{ fontSize: "0.8125rem", color: "text.secondary" }}>
                        {r.code}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 }, textAlign: "right" }}>
                      <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                        <Tooltip title={t("actions.edit")}>
                          <IconButton
                            size="small"
                            onClick={() => openEdit(r)}
                            aria-label={t("actions.edit")}
                            sx={{ borderRadius: 1, color: "text.secondary", "&:hover": { color: "primary.main", bgcolor: "action.hover" } }}>
                            <EditOutlinedIcon sx={{ fontSize: "1rem" }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={t("actions.delete")}>
                          <IconButton
                            size="small"
                            onClick={() => setDeleteTarget(r)}
                            color="error"
                            aria-label={t("actions.delete")}
                            sx={{ borderRadius: 1, "&:hover": { bgcolor: "action.hover" } }}>
                            <DeleteOutlineIcon sx={{ fontSize: "1rem" }} />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Box>

      <Dialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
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
          <span>{editing ? t("seo.redirects.edit") : t("seo.redirects.add")}</span>
          <IconButton
            aria-label={t("actions.close")}
            onClick={() => setDialogOpen(false)}
            size="small"
            sx={{
              color: "text.secondary",
              "&:hover": { bgcolor: "action.hover", color: "text.primary" },
            }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </DialogTitle>
        <DialogContent sx={{ px: 2.5, py: 2, "&:first-of-type": { pt: 2 } }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {formError && (
              <Typography color="error" variant="body2" sx={{ fontSize: "0.8125rem" }}>
                {formError}
              </Typography>
            )}
            <TextField
              label={t("seo.redirects.oldUrl")}
              value={oldUrl}
              onChange={(e) => setOldUrl(e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              placeholder="/old-page"
              sx={{ "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
            />
            <TextField
              label={t("seo.redirects.newUrl")}
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              fullWidth
              size="small"
              variant="outlined"
              placeholder="/new-page"
              sx={{ "& .MuiInputBase-root": { fontSize: "0.875rem" } }}
            />
            <FormControl fullWidth size="small">
              <InputLabel id="redirect-code-label">{t("seo.redirects.statusCode")}</InputLabel>
              <Select
                labelId="redirect-code-label"
                value={code}
                label={t("seo.redirects.statusCode")}
                onChange={(e) => setCode(Number(e.target.value) as 307 | 308)}
                sx={{ fontSize: "0.875rem" }}>
                {REDIRECT_CODES.map((c) => (
                  <MenuItem key={c.value} value={c.value} sx={{ fontSize: "0.875rem" }}>
                    {t(`seo.redirects.${c.labelKey}`, { code: c.value })}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions
          sx={{
            px: 2.5,
            py: 1.5,
            gap: 1,
            borderTop: "1px solid",
            borderColor: "divider",
            bgcolor: "grey.50",
          }}>
          <Button size="small" onClick={() => setDialogOpen(false)} sx={{ textTransform: "none", fontWeight: 500 }}>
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
      </Dialog>

      <DeleteConfirmDialog
        open={!!deleteTarget}
        title={t("seo.redirects.deleteTitle")}
        message={deleteTarget ? t("seo.redirects.deleteMessage", { oldUrl: deleteTarget.old_url, newUrl: deleteTarget.new_url }) : ""}
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
        isLoading={deleting}
      />
    </>
  );
}
