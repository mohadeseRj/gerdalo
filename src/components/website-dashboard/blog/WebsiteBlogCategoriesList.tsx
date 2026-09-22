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
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import { useTheme } from "@mui/material/styles";
import SearchIcon from "@mui/icons-material/Search";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import AddIcon from "@mui/icons-material/Add";
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined";
import CloseIcon from "@mui/icons-material/Close";
import KeyboardArrowLeft from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import { blogAdminService } from "@/services/blogAdminService";
import type { BlogCategory } from "@/types/blog";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import DeleteConfirmDialog from "@/components/common/DeleteConfirmDialog";
import { SEOOverridePanel } from "./SEOOverridePanel";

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

interface FormDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (data: { name: string; slug: string; description: string }) => void;
  loading: boolean;
  editing: BlogCategory | null;
}

function CategoryFormDialog({ open, onClose, onSubmit, loading, editing }: FormDialogProps) {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [tab, setTab] = useState<"general" | "seo">("general");
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: "success" | "error" }>({ open: false, message: "", severity: "success" });

  useEffect(() => {
    if (open) {
      setName(editing?.name ?? "");
      setSlug(editing?.slug ?? "");
      setDescription(editing?.description ?? "");
      setSlugManuallyEdited(!!editing);
      setTab("general");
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
    onSubmit({ name: name.trim(), slug: slug.trim(), description: description.trim() });
  };

  const isValid = name.trim().length > 0 && slug.trim().length > 0;

  return (
    <>
      <Dialog open={open} onClose={() => !loading && onClose()} maxWidth="sm" fullWidth PaperProps={{ sx: { borderRadius: 2.5 } }}>
        <DialogContent sx={{ p: 0 }}>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 3, pt: 2.5, pb: 2 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: "1rem", color: "text.primary" }}>
              {editing ? t("blog.categories.edit") : t("blog.categories.new")}
            </Typography>
            <IconButton onClick={onClose} disabled={loading} size="small" sx={{ borderRadius: 1.5, color: "text.secondary" }}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>
          <Divider />

          <Box sx={{ px: 3, pt: 1.5 }}>
            <Tabs value={tab} onChange={(_, value: "general" | "seo") => setTab(value)}>
              <Tab value="general" label={t("common.general")} sx={{ textTransform: "none" }} />
              <Tab value="seo" label={t("common.seo")} disabled={!editing} sx={{ textTransform: "none" }} />
            </Tabs>
          </Box>

          {tab === "general" ? (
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
                  placeholder={t("blog.categories.namePlaceholder")}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5, "& fieldset": { borderColor: "divider" } } }}
                />
                <TextField
                  label={t("common.slug")}
                  value={slug}
                  onChange={(e) => handleSlugChange(e.target.value)}
                  required
                  fullWidth
                  size="small"
                  placeholder={t("blog.categories.slugPlaceholder")}
                  helperText={t("blog.categories.slugHelp")}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5, fontFamily: "monospace", "& fieldset": { borderColor: "divider" } } }}
                />
                <TextField
                  label={t("common.description")}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  fullWidth
                  size="small"
                  multiline
                  rows={2}
                  placeholder={t("blog.categories.descriptionPlaceholder")}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5, "& fieldset": { borderColor: "divider" } } }}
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
          ) : editing ? (
            <Box sx={{ px: 3, pt: 2.5, pb: 3 }}>
              <SEOOverridePanel
                entityType="blog_category"
                entityId={editing.id}
                locale={locale}
                helperTitle={name}
                onSnack={(message, severity) => setSnack({ open: true, message, severity })}
              />
            </Box>
          ) : null}
        </DialogContent>
      </Dialog>

      <Snackbar open={snack.open} autoHideDuration={3500} onClose={() => setSnack((s) => ({ ...s, open: false }))} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        <Alert onClose={() => setSnack((s) => ({ ...s, open: false }))} severity={snack.severity} variant="filled" sx={{ borderRadius: 1.5 }}>
          {snack.message}
        </Alert>
      </Snackbar>
    </>
  );
}

export default function WebsiteBlogCategoriesList() {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [items, setItems] = useState<BlogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<BlogCategory | null>(null);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [categoryToDelete, setCategoryToDelete] = useState<BlogCategory | null>(null);
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" }>({
    open: false, message: "", severity: "success",
  });

  const fetchCategories = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await blogAdminService.listCategories(locale, { per_page: rowsPerPage, page: page + 1, search: debouncedSearch || undefined });
      setItems(res.data.data);
      setTotal(res.data.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("blog.categories.errors.load"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchCategories(); }, [locale, page, rowsPerPage, debouncedSearch]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const t = setTimeout(() => { setDebouncedSearch(searchQuery); setPage(0); }, 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const openAdd = () => { setEditing(null); setDialogOpen(true); };
  const openEdit = (cat: BlogCategory) => { setEditing(cat); setDialogOpen(true); };

  const handleSubmit = async (data: { name: string; slug: string; description: string }) => {
    setSubmitLoading(true);
    try {
      if (editing) {
        await blogAdminService.updateCategory(locale, editing.id, { name: data.name, slug: data.slug, description: data.description || null });
        setSnack({ open: true, message: t("blog.categories.updated"), severity: "success" });
      } else {
        await blogAdminService.createCategory(locale, { name: data.name, slug: data.slug, description: data.description || null });
        setSnack({ open: true, message: t("blog.categories.created"), severity: "success" });
      }
      setDialogOpen(false);
      fetchCategories();
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("common.requestFailed"), severity: "error" });
    } finally {
      setSubmitLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!categoryToDelete) return;
    try {
      await blogAdminService.deleteCategory(locale, categoryToDelete.id);
      setSnack({ open: true, message: t("blog.categories.deleted"), severity: "success" });
      setDeleteDialogOpen(false);
      setCategoryToDelete(null);
      fetchCategories();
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
            placeholder={t("blog.categories.search")}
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
            {t("blog.categories.add")}
          </Button>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mx: 2.5, mt: 2, borderRadius: 1.5 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <TableContainer>
          <Table sx={{ minWidth: 500 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[t("common.name"), t("common.slug"), t("common.description"), ""].map((label, i) => (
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
                      ...(i === 3 && { width: 80, textAlign: "right" }),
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
                    <TableCell sx={{ py: "8px", px: 2.5 }}><Skeleton width="60%" /></TableCell>
                    <TableCell sx={{ py: "8px" }}><Skeleton width="50%" /></TableCell>
                    <TableCell sx={{ py: "8px" }}><Skeleton width="70%" /></TableCell>
                    <TableCell sx={{ py: "8px" }} />
                  </TableRow>
                ))
              ) : items.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} sx={{ py: 8, textAlign: "center" }}>
                    <CategoryOutlinedIcon sx={{ fontSize: "2.5rem", color: "text.disabled", mb: 1.5 }} />
                    <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                      {debouncedSearch ? t("blog.categories.noMatch", { query: debouncedSearch }) : t("blog.categories.empty")}
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                items.map((cat) => (
                  <TableRow
                    key={cat.id}
                    sx={{ "&:last-child td": { borderBottom: 0 }, "&:hover": { bgcolor: "action.hover" }, transition: "background 0.15s" }}>
                    <TableCell sx={{ py: "8px", px: 2.5 }}>
                      <Typography
                        sx={{ fontSize: "0.875rem", fontWeight: 500, color: "text.primary", cursor: "pointer", "&:hover": { color: "primary.main" }, transition: "color 0.15s" }}
                        onClick={() => openEdit(cat)}>
                        {cat.name}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2.5 }}>
                      <Typography sx={{ fontSize: "0.8125rem", color: "text.secondary", fontFamily: "monospace" }}>
                        {cat.slug}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2.5, maxWidth: 280 }}>
                      <Typography noWrap sx={{ fontSize: "0.8125rem", color: "text.secondary" }} title={cat.description || ""}>
                        {cat.description || <span style={{ color: "var(--mui-palette-text-disabled)" }}>—</span>}
                      </Typography>
                    </TableCell>
                    <TableCell sx={{ py: "8px", px: 2.5, textAlign: "right" }}>
                      <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                        <Tooltip title={t("common.edit")}>
                          <IconButton size="small" onClick={() => openEdit(cat)} sx={{ borderRadius: 1, color: "text.secondary", "&:hover": { color: "primary.main", bgcolor: "action.hover" } }}>
                            <EditOutlinedIcon sx={{ fontSize: "1rem" }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={t("common.delete")}>
                          <IconButton size="small" onClick={() => { setCategoryToDelete(cat); setDeleteDialogOpen(true); }} sx={{ borderRadius: 1, color: "text.secondary", "&:hover": { color: "error.main", bgcolor: "error.50" } }}>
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
                  colSpan={4}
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

      <CategoryFormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSubmit={handleSubmit}
        loading={submitLoading}
        editing={editing}
      />

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        title={t("blog.categories.deleteTitle")}
        message={categoryToDelete ? t("blog.categories.deleteMessage", { name: categoryToDelete.name }) : ""}
        onClose={() => { setDeleteDialogOpen(false); setCategoryToDelete(null); }}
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
