"use client";

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableFooter from "@mui/material/TableFooter";
import TablePagination from "@mui/material/TablePagination";
import TableRow from "@mui/material/TableRow";
import TableHead from "@mui/material/TableHead";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogContent from "@mui/material/DialogContent";
import Tooltip from "@mui/material/Tooltip";
import Skeleton from "@mui/material/Skeleton";
import Alert from "@mui/material/Alert";
import Snackbar from "@mui/material/Snackbar";
import CircularProgress from "@mui/material/CircularProgress";
import Divider from "@mui/material/Divider";
import Chip from "@mui/material/Chip";
import { useTheme } from "@mui/material/styles";
import SearchIcon from "@mui/icons-material/Search";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import AddIcon from "@mui/icons-material/Add";
import LabelOutlinedIcon from "@mui/icons-material/LabelOutlined";
import CloseIcon from "@mui/icons-material/Close";
import KeyboardArrowLeft from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import { blogAdminService } from "@/services/blogAdminService";
import type { BlogTag } from "@/types/blog";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import DeleteConfirmDialog from "@/components/common/DeleteConfirmDialog";

function PaginationActions({
  count,
  page,
  rowsPerPage,
  onPageChange,
}: {
  count: number;
  page: number;
  rowsPerPage: number;
  onPageChange: (e: React.MouseEvent<HTMLButtonElement>, p: number) => void;
}) {
  const theme = useTheme();
  return (
    <Box sx={{ display: "flex", gap: 0.5, px: 1 }}>
      <IconButton onClick={(e) => onPageChange(e, page - 1)} disabled={page === 0} size="small" sx={{ borderRadius: 1 }}>
        {theme.direction === "rtl" ? <KeyboardArrowRight fontSize="small" /> : <KeyboardArrowLeft fontSize="small" />}
      </IconButton>
      <IconButton onClick={(e) => onPageChange(e, page + 1)} disabled={page >= Math.ceil(count / rowsPerPage) - 1} size="small" sx={{ borderRadius: 1 }}>
        {theme.direction === "rtl" ? <KeyboardArrowLeft fontSize="small" /> : <KeyboardArrowRight fontSize="small" />}
      </IconButton>
    </Box>
  );
}

function slugFromName(name: string): string {
  return name.toLowerCase().trim().replace(/[^\w\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-");
}

interface TagFormDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; slug: string }) => void;
  loading: boolean;
  editing: BlogTag | null;
}

function TagFormDialog({ open, onClose, onSubmit, loading, editing }: TagFormDialogProps) {
  const t = useTranslations("common.dashboard");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);

  useEffect(() => {
    if (open) {
      setName(editing?.name ?? "");
      setSlug(editing?.slug ?? "");
      setSlugManuallyEdited(!!editing);
    }
  }, [open, editing]);

  const handleNameChange = (value: string) => {
    setName(value);
    if (!slugManuallyEdited) setSlug(slugFromName(value));
  };

  const handleSlugChange = (value: string) => {
    setSlug(value);
    setSlugManuallyEdited(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !slug.trim()) return;
    onSubmit({ name: name.trim(), slug: slug.trim() });
  };

  const isValid = name.trim().length > 0 && slug.trim().length > 0;

  return (
    <Dialog open={open} onClose={() => !loading && onClose()} maxWidth="xs" fullWidth PaperProps={{ sx: { borderRadius: 2.5 } }}>
      <DialogContent sx={{ p: 0 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 3, pt: 2.5, pb: 2 }}>
          <Typography variant="h6" sx={{ fontWeight: 700, fontSize: "1rem", color: "text.primary" }}>
            {editing ? t("blog.tags.edit") : t("blog.tags.new")}
          </Typography>
          <IconButton onClick={onClose} disabled={loading} size="small" sx={{ borderRadius: 1.5, color: "text.secondary" }}>
            <CloseIcon fontSize="small" />
          </IconButton>
        </Box>
        <Divider />
        <Box component="form" onSubmit={handleSubmit} sx={{ px: 3, pt: 2.5, pb: 3 }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <TextField
              label={t("common.name")}
              value={name}
              onChange={(e) => handleNameChange(e.target.value)}
              required
              fullWidth
              size="small"
              autoFocus
              placeholder={t("blog.tags.namePlaceholder")}
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5, "& fieldset": { borderColor: "divider" } } }}
            />
            <TextField
              label={t("common.slug")}
              value={slug}
              onChange={(e) => handleSlugChange(e.target.value)}
              required
              fullWidth
              size="small"
              placeholder={t("blog.tags.slugPlaceholder")}
              helperText={t("blog.tags.slugHelp")}
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5, fontFamily: "monospace", "& fieldset": { borderColor: "divider" } } }}
            />
          </Box>
          <Box sx={{ display: "flex", justifyContent: "flex-end", gap: 1, mt: 3 }}>
            <Button onClick={onClose} disabled={loading} sx={{ borderRadius: 1.5, textTransform: "none", color: "text.secondary" }}>
              {t("common.cancel")}
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={loading || !isValid}
              disableElevation
              startIcon={loading ? <CircularProgress size={14} color="inherit" /> : undefined}
              sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600 }}>
              {loading ? t("common.saving") : editing ? t("common.update") : t("common.create")}
            </Button>
          </Box>
        </Box>
      </DialogContent>
    </Dialog>
  );
}

export default function WebsiteBlogTagsList() {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [items, setItems] = useState<BlogTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BlogTag | null>(null);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [tagToDelete, setTagToDelete] = useState<BlogTag | null>(null);
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" }>({
    open: false, message: "", severity: "success",
  });

  const fetchTags = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await blogAdminService.listTags(locale, { per_page: rowsPerPage, page: page + 1, search: debouncedSearch || undefined });
      setItems(res.data.data);
      setTotal(res.data.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("blog.tags.errors.load"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchTags(); }, [locale, page, rowsPerPage, debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(searchQuery); setPage(0); }, 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const openAdd = () => { setEditing(null); setDialogOpen(true); };
  const openEdit = (tag: BlogTag) => { setEditing(tag); setDialogOpen(true); };

  const handleSubmit = async (data: { name: string; slug: string }) => {
    setSubmitLoading(true);
    try {
      if (editing) {
        await blogAdminService.updateTag(locale, editing.id, { name: data.name, slug: data.slug });
        setSnack({ open: true, message: t("blog.tags.updated"), severity: "success" });
      } else {
        await blogAdminService.createTag(locale, { name: data.name, slug: data.slug });
        setSnack({ open: true, message: t("blog.tags.created"), severity: "success" });
      }
      setDialogOpen(false);
      fetchTags();
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("common.requestFailed"), severity: "error" });
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!tagToDelete) return;
    try {
      await blogAdminService.deleteTag(locale, tagToDelete.id);
      setSnack({ open: true, message: t("blog.tags.deleted"), severity: "success" });
      setDeleteDialogOpen(false);
      setTagToDelete(null);
      fetchTags();
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("common.deleteFailed"), severity: "error" });
    }
  };

  return (
    <>
      <Box className="wd-card" sx={{ bgcolor: "background.paper", border: "1px solid", borderColor: "divider", borderRadius: 2, overflow: "hidden" }}>
        {/* Toolbar */}
        <Box sx={{ px: 2.5, py: 2, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, flexWrap: "wrap", borderBottom: "1px solid", borderColor: "divider" }}>
          <TextField
            placeholder={t("blog.tags.search")}
            size="small"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            sx={{
              width: 240,
              "& .MuiOutlinedInput-root": { borderRadius: 1.5, fontSize: "0.875rem", "& fieldset": { borderColor: "divider" } },
            }}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: "1.1rem", color: "text.disabled" }} />
                  </InputAdornment>
                ),
              },
            }}
          />
          <Button
            variant="contained"
            startIcon={<AddIcon sx={{ fontSize: "1.1rem !important" }} />}
            onClick={openAdd}
            disableElevation
            sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }}>
            {t("blog.tags.add")}
          </Button>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mx: 2.5, mt: 2, borderRadius: 1.5 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <TableContainer>
          <Table sx={{ minWidth: 400 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[t("common.name"), t("common.slug"), ""].map((label, i) => (
                  <TableCell
                    key={i}
                    sx={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.07em",
                      color: "text.secondary",
                      py: 1.25,
                      px: 2.5,
                      borderBottom: "1px solid",
                      borderColor: "divider",
                      ...(i === 2 && { width: 80, textAlign: "right" }),
                    }}>
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell sx={{ py: "8px", px: 2.5 }}><Skeleton width="50%" /></TableCell>
                    <TableCell sx={{ py: "8px" }}><Skeleton width="40%" /></TableCell>
                    <TableCell sx={{ py: "8px" }} />
                  </TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={3} sx={{ py: 8, textAlign: "center" }}>
                    <LabelOutlinedIcon sx={{ fontSize: "2.5rem", color: "text.disabled", mb: 1.5 }} />
                    <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                      {debouncedSearch ? t("blog.tags.noMatch", { query: debouncedSearch }) : t("blog.tags.empty")}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                items.map((tag) => (
                  <TableRow
                    key={tag.id}
                    sx={{ "&:last-child td": { borderBottom: 0 }, "&:hover": { bgcolor: "action.hover" }, transition: "background 0.15s" }}>
                    <TableCell sx={{ py: "8px", px: 2.5 }}>
                      <Chip
                        label={tag.name}
                        size="small"
                        onClick={() => openEdit(tag)}
                        sx={{
                          fontSize: "0.8125rem",
                          fontWeight: 500,
                          borderRadius: 1.5,
                          bgcolor: "action.hover",
                          color: "text.primary",
                          cursor: "pointer",
                          height: 26,
                          "&:hover": { bgcolor: "action.selected", color: "primary.main" },
                        }}
                      />
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2.5 }}>
                      <Typography sx={{ fontSize: "0.8125rem", color: "text.secondary", fontFamily: "monospace" }}>
                        {tag.slug}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2.5, textAlign: "right" }}>
                      <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                        <Tooltip title={t("common.edit")}>
                          <IconButton size="small" onClick={() => openEdit(tag)} sx={{ borderRadius: 1, color: "text.secondary", "&:hover": { color: "primary.main", bgcolor: "action.hover" } }}>
                            <EditOutlinedIcon sx={{ fontSize: "1rem" }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={t("common.delete")}>
                          <IconButton size="small" onClick={() => { setTagToDelete(tag); setDeleteDialogOpen(true); }} sx={{ borderRadius: 1, color: "text.secondary", "&:hover": { color: "error.main", bgcolor: "error.50" } }}>
                            <DeleteOutlineIcon sx={{ fontSize: "1rem" }} />
                          </IconButton>
                        </Tooltip>
                      </Box>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TablePagination
                  rowsPerPageOptions={[5, 10, 25]}
                  colSpan={3}
                  count={total}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={(_, newPage) => setPage(newPage)}
                  onRowsPerPageChange={(e) => { setRowsPerPage(parseInt(e.target.value, 10)); setPage(0); }}
                  ActionsComponent={PaginationActions}
                  labelRowsPerPage={t("common.rowsPerPage")}
                  labelDisplayedRows={({ from, to, count }) =>
                    t("common.paginationDisplayed", {
                      from,
                      to,
                      count: count === -1 ? t("common.moreThan", { count: to }) : count,
                    })
                  }
                  sx={{
                    borderTop: "1px solid",
                    borderColor: "divider",
                    "& .MuiTablePagination-select": { fontSize: "0.8125rem" },
                    "& .MuiTablePagination-displayedRows": { fontSize: "0.8125rem", color: "text.secondary" },
                    "& .MuiTablePagination-selectLabel": { fontSize: "0.8125rem", color: "text.secondary" },
                  }}
                />
              </TableRow>
            </TableFooter>
          </Table>
        </TableContainer>
      </Box>

      <TagFormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSubmit}
        loading={submitLoading}
        editing={editing}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        title={t("blog.tags.deleteTitle")}
        message={tagToDelete ? t("blog.tags.deleteMessage", { name: tagToDelete.name }) : ""}
        onClose={() => { setDeleteDialogOpen(false); setTagToDelete(null); }}
        onConfirm={handleDeleteConfirm}
      />

      <Snackbar
        open={snack.open}
        autoHideDuration={4000}
        onClose={() => setSnack((p) => ({ ...p, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        <Alert onClose={() => setSnack((p) => ({ ...p, open: false }))} severity={snack.severity} sx={{ borderRadius: 1.5 }}>
          {snack.message}
        </Alert>
      </Snackbar>
    </>
  );
}
