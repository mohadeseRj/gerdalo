"use client";

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MenuItem from "@mui/material/MenuItem";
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
import Tooltip from "@mui/material/Tooltip";
import Skeleton from "@mui/material/Skeleton";
import Snackbar from "@mui/material/Snackbar";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { blogAdminService } from "@/services/blogAdminService";
import type { Blog, BlogCategory } from "@/types/blog";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/lib/router";
import { formatBlogDate } from "@/lib/blog-utils";
import SearchIcon from "@mui/icons-material/Search";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import AddIcon from "@mui/icons-material/Add";
import KeyboardArrowLeft from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import TableEmptyState from "@/components/common/TableEmptyState";
import { useTheme } from "@mui/material/styles";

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
      <IconButton
        onClick={(e) => onPageChange(e, page - 1)}
        disabled={page === 0}
        size="small"
        sx={{ borderRadius: 1 }}>
        {theme.direction === "rtl" ? <KeyboardArrowRight fontSize="small" /> : <KeyboardArrowLeft fontSize="small" />}
      </IconButton>
      <IconButton
        onClick={(e) => onPageChange(e, page + 1)}
        disabled={page >= Math.ceil(count / rowsPerPage) - 1}
        size="small"
        sx={{ borderRadius: 1 }}>
        {theme.direction === "rtl" ? <KeyboardArrowLeft fontSize="small" /> : <KeyboardArrowRight fontSize="small" />}
      </IconButton>
    </Box>
  );
}

function StatusBadge({ published }: { published: boolean }) {
  const t = useTranslations("common.dashboard");
  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.6,
        px: 1.25,
        py: 0.35,
        borderRadius: 5,
        bgcolor: published ? "rgba(5, 150, 105, 0.1)" : "rgba(107, 114, 128, 0.1)",
      }}>
      <Box
        sx={{
          width: 5,
          height: 5,
          borderRadius: "50%",
          bgcolor: published ? "#059669" : "#9ca3af",
        }}
      />
      <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, color: published ? "#059669" : "#6b7280", letterSpacing: "0.03em" }}>
        {published ? t("common.published") : t("common.draft")}
      </Typography>
    </Box>
  );
}

function StatCard({ label, value, icon }: { label: string; value: number | string; icon: React.ReactNode }) {
  return (
    <Box
      className="wd-card"
      sx={{
        flex: 1,
        minWidth: 100,
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        px: 2.5,
        py: 2,
        bgcolor: "background.paper",
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 2,
      }}>
      <Box sx={{ color: "text.disabled", display: "flex", alignItems: "center" }}>{icon}</Box>
      <Box>
        <Typography sx={{ fontSize: "1.25rem", fontWeight: 700, color: "text.primary", lineHeight: 1.2 }}>{value}</Typography>
        <Typography sx={{ fontSize: "0.7rem", color: "text.disabled", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em" }}>{label}</Typography>
      </Box>
    </Box>
  );
}

function isPublished(blog: Blog): boolean {
  if (!blog.published_at) return false;
  try {
    return new Date(blog.published_at) <= new Date();
  } catch {
    return false;
  }
}

export default function WebsiteBlogList() {
  const interfaceText = useTranslations("panel.interfaceLabels");
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const router = useRouter();
  const [blogs, setBlogs] = useState<Blog[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [allCount, setAllCount] = useState(0);
  const [publishedCount, setPublishedCount] = useState(0);
  const [draftCount, setDraftCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"" | "published" | "draft">("");
  const [categoryFilter, setCategoryFilter] = useState<number | "">("");
  const [creating, setCreating] = useState(false);
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [createTitle, setCreateTitle] = useState("");
  const [createCategoryId, setCreateCategoryId] = useState<number | "">("");
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(false);
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" }>({
    open: false,
    message: "",
    severity: "success",
  });

  useEffect(() => {
    if (window.sessionStorage.getItem("gerdalo-blog-deleted") === "true") {
      window.sessionStorage.removeItem("gerdalo-blog-deleted");
      setSnack({ open: true, message: t("blog.posts.deleted"), severity: "success" });
    }
  }, [t]);

  const fetchBlogs = async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await blogAdminService.list(locale, {
        per_page: rowsPerPage,
        page: page + 1,
        search: debouncedSearch || undefined,
        status: statusFilter || undefined,
        category_id: categoryFilter === "" ? undefined : categoryFilter,
      });
      const data = response.data.data;
      setBlogs(data);
      setTotal(response.data.total);
      setAllCount(response.data.all_count ?? response.data.total);
      setPublishedCount(response.data.published_count ?? 0);
      setDraftCount(response.data.draft_count ?? 0);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("blog.posts.errors.load"));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBlogs();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, rowsPerPage, debouncedSearch, statusFilter, categoryFilter, locale]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setCategoriesLoading(true);
        const res = await blogAdminService.listCategories(locale, { per_page: 100 });
        if (!cancelled) setCategories(res.data.data);
      } catch (err) {
        if (!cancelled) {
          const message = err instanceof ApiError ? err.message : t("blog.categories.errors.load");
          setSnack({ open: true, message, severity: "error" });
        }
      } finally {
        if (!cancelled) setCategoriesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setPage(0);
    }, 400);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const hasFilters = Boolean(debouncedSearch || statusFilter || categoryFilter);

  const openCreateDialog = async () => {
    setCreateTitle("");
    setCreateCategoryId("");
    setCreateDialogOpen(true);
  };

  const handleCreateBlog = async () => {
    if (creating || !createTitle.trim() || !createCategoryId) return;
    try {
      setCreating(true);
      setError(null);
      const res = await blogAdminService.create(locale, {
        title: createTitle.trim(),
        blog_category_id: Number(createCategoryId),
      });
      setCreateDialogOpen(false);
      router.push(PageUrls.WebsiteDashboard.BlogEdit(res.data.id));
    } catch (err) {
      const message = err instanceof ApiError ? err.message : t("blog.posts.errors.create");
      setError(message);
      setSnack({ open: true, message, severity: "error" });
    } finally {
      setCreating(false);
    }
  };

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      {/* Stats row */}
      <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
        <StatCard
          label={t("common.total")}
          value={loading && allCount === 0 ? "—" : allCount}
          icon={<ArticleOutlinedIcon sx={{ fontSize: "1.35rem" }} />}
        />
        <StatCard
          label={t("common.published")}
          value={loading && allCount === 0 ? "—" : publishedCount}
          icon={
            <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#059669" }} />
          }
        />
        <StatCard
          label={t("common.drafts")}
          value={loading && allCount === 0 ? "—" : draftCount}
          icon={
            <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "#9ca3af" }} />
          }
        />
      </Box>

      {/* Main card */}
      <Box
        className="wd-card"
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          overflow: "hidden",
        }}>
        {/* Toolbar */}
        <Box
          sx={{
            px: { xs: 2, sm: 2.5 },
            py: 2,
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 2,
            flexWrap: "wrap",
            borderBottom: "1px solid",
            borderColor: "divider",
          }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexWrap: "wrap" }}>
            <TextField
              placeholder={t("blog.posts.search")}
              size="small"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              sx={{
                width: 260,
                "& .MuiOutlinedInput-root": {
                  borderRadius: 1.5,
                  fontSize: "0.875rem",
                  "& fieldset": { borderColor: "divider" },
                  "&:hover fieldset": { borderColor: "text.disabled" },
                },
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
            {debouncedSearch && (
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                {t("blog.posts.searchResults", { count: total, query: debouncedSearch })}
              </Typography>
            )}
            <FormControl size="small" sx={{ minWidth: 150 }}>
              <InputLabel id="blog-status-filter-label">{t("common.status")}</InputLabel>
              <Select
                labelId="blog-status-filter-label"
                label={t("common.status")}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "" | "published" | "draft");
                  setPage(0);
                }}
                sx={{ borderRadius: 1.5, fontSize: "0.875rem" }}>
                <MenuItem value="">{t("common.all")}</MenuItem>
                <MenuItem value="published">{t("common.published")}</MenuItem>
                <MenuItem value="draft">{t("common.draft")}</MenuItem>
              </Select>
            </FormControl>
            <FormControl size="small" sx={{ minWidth: 170 }}>
              <InputLabel id="blog-category-filter-label">{t("common.category")}</InputLabel>
              <Select
                labelId="blog-category-filter-label"
                label={t("common.category")}
                value={categoryFilter}
                onChange={(e) => {
                  const value = String(e.target.value);
                  setCategoryFilter(value === "" ? "" : Number(value));
                  setPage(0);
                }}
                disabled={categoriesLoading}
                sx={{ borderRadius: 1.5, fontSize: "0.875rem" }}>
                <MenuItem value="">{t("common.all")}</MenuItem>
                {categories.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "flex-end",
              width: { xs: "100%", sm: "auto" },
            }}>
            <Button
              variant="contained"
              startIcon={<AddIcon sx={{ fontSize: "1.1rem !important" }} />}
              onClick={openCreateDialog}
              disableElevation
              sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600, fontSize: "0.8125rem" }}>
              {t("blog.posts.add")}
            </Button>
          </Box>
        </Box>

        {error && (
          <Alert severity="error" sx={{ mx: 2.5, mt: 2, borderRadius: 1.5 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {/* Table */}
        <TableContainer>
          <Table sx={{ minWidth: 600 }}>
            <TableHead>
              <TableRow className="wd-table-head-row">
                {[t("common.title"), t("common.category"), t("common.status"), t("blog.posts.internal"), t("blog.posts.external"), t("blog.posts.publishDate"), ""].map((label, i) => (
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
                      ...([3, 4].includes(i) && { width: 72, textAlign: "center" }),
                      ...(i === 6 && { width: 80, textAlign: "right" }),
                    }}>
                    {label}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                Array.from({ length: rowsPerPage > 5 ? 5 : rowsPerPage }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                      <Skeleton width="70%" height={18} />
                    </TableCell>
                    <TableCell sx={{ py: "8px" }}><Skeleton width={80} /></TableCell>
                    <TableCell sx={{ py: "8px" }}><Skeleton width={70} height={22} sx={{ borderRadius: 5 }} /></TableCell>
                    <TableCell sx={{ py: "8px" }} align="center"><Skeleton width={24} sx={{ mx: "auto" }} /></TableCell>
                    <TableCell sx={{ py: "8px" }} align="center"><Skeleton width={24} sx={{ mx: "auto" }} /></TableCell>
                    <TableCell sx={{ py: "8px" }}><Skeleton width={80} /></TableCell>
                    <TableCell sx={{ py: "8px" }} />
                  </TableRow>
                ))
              ) : blogs.length === 0 ? (
                <TableEmptyState
                  colSpan={7}
                  icon={<ArticleOutlinedIcon />}
                  message={
                    debouncedSearch
                      ? t("blog.posts.noMatch", { query: debouncedSearch })
                      : hasFilters
                        ? t("blog.posts.noFilterMatch")
                        : t("blog.posts.empty")
                  }
                />
              ) : (
                blogs.map((blog) => {
                  const pub = isPublished(blog);
                  return (
                    <TableRow
                      key={blog.id}
                      sx={{
                        "&:last-child td": { borderBottom: 0 },
                        "&:hover": { bgcolor: "action.hover" },
                        transition: "background 0.15s",
                      }}>
                      <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 }, maxWidth: 280 }}>
                        <Typography
                          component={Link}
                          href={PageUrls.WebsiteDashboard.BlogEdit(blog.id)}
                          sx={{
                            fontSize: "0.875rem",
                            fontWeight: 500,
                            color: "text.primary",
                            textDecoration: "none",
                            display: "block",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            "&:hover": { color: "primary.main" },
                            transition: "color 0.15s",
                          }}
                          title={blog.title}>
                          {blog.title}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        <Typography variant="body2" sx={{ fontSize: "0.8125rem", color: "text.secondary" }}>
                          {blog.category?.name ?? "—"}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        <StatusBadge published={pub} />
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2, textAlign: "center" }}>
                        <Typography variant="body2" sx={{ fontSize: "0.8125rem", color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                          {blog.internal_links_count ?? 0}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2, textAlign: "center" }}>
                        <Typography variant="body2" sx={{ fontSize: "0.8125rem", color: "text.secondary", fontVariantNumeric: "tabular-nums" }}>
                          {blog.external_links_count ?? 0}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        <Typography variant="body2" sx={{ fontSize: "0.8125rem", color: "text.disabled", whiteSpace: "nowrap" }}>
                          {formatBlogDate(blog.published_at, locale) || "—"}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 }, textAlign: "right" }}>
                        <Box sx={{ display: "flex", gap: 0.5, justifyContent: "flex-end" }}>
                          <Tooltip title={t("common.edit")}>
                            <IconButton
                              component={Link}
                              href={PageUrls.WebsiteDashboard.BlogEdit(blog.id)}
                              size="small"
                              sx={{ borderRadius: 1, color: "text.secondary", "&:hover": { color: "primary.main", bgcolor: "action.hover" } }}>
                              <EditOutlinedIcon sx={{ fontSize: "1rem" }} />
                            </IconButton>
                          </Tooltip>
                          {pub && (
                            <Tooltip title={t("blog.posts.viewOnSite")}>
                              <IconButton
                                component={Link}
                                href={PageUrls.Website.BlogPost(blog.slug)}
                                target="_blank"
                                rel={interfaceText("linkRelation")}
                                size="small"
                                sx={{ borderRadius: 1, color: "text.secondary", "&:hover": { color: "primary.main", bgcolor: "action.hover" } }}>
                                <OpenInNewIcon sx={{ fontSize: "1rem" }} />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
            <TableFooter>
              <TableRow>
                <TablePagination
                  rowsPerPageOptions={[5, 10, 25]}
                  colSpan={7}
                  count={total}
                  rowsPerPage={rowsPerPage}
                  page={page}
                  onPageChange={(_, newPage) => setPage(newPage)}
                  onRowsPerPageChange={(e) => {
                    setRowsPerPage(parseInt(e.target.value, 10));
                    setPage(0);
                  }}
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
      <Dialog
        open={createDialogOpen}
        onClose={() => !creating && setCreateDialogOpen(false)}
        maxWidth="xs"
        fullWidth
        PaperProps={{ sx: { borderRadius: 2.5 } }}>
        <DialogTitle
          sx={{
            fontSize: "1rem",
            fontWeight: 700,
            px: 3,
            pt: 2.5,
            pb: 1.5,
          }}>
          {t("blog.posts.new")}
        </DialogTitle>
        <DialogContent sx={{ px: 3, pt: 1, pb: 2.5 }}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <TextField
              label={t("common.title")}
              value={createTitle}
              onChange={(e) => setCreateTitle(e.target.value)}
              fullWidth
              size="small"
              autoFocus
              placeholder={t("blog.posts.titlePlaceholder")}
              sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5, "& fieldset": { borderColor: "divider" } } }}
            />
            <FormControl fullWidth size="small" sx={{ "& .MuiOutlinedInput-root, & .MuiSelect-select": { borderRadius: 1.5, fontSize: "0.875rem" } }}>
              <InputLabel id="create-blog-category-label">{t("common.category")}</InputLabel>
              <Select
                labelId="create-blog-category-label"
                label={t("common.category")}
                value={createCategoryId}
                onChange={(e) => { const value = String(e.target.value); setCreateCategoryId(value === "" ? "" : Number(value)); }}
                disabled={categoriesLoading}
              >
                <MenuItem value="">
                  <em>{t("blog.posts.selectCategory")}</em>
                </MenuItem>
                {categories.map((c) => (
                  <MenuItem key={c.id} value={c.id}>
                    {c.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={() => setCreateDialogOpen(false)} disabled={creating} sx={{ textTransform: "none", borderRadius: 1.5, color: "text.secondary" }}>
            {t("common.cancel")}
          </Button>
          <Button
            onClick={handleCreateBlog}
            variant="contained"
            disableElevation
            disabled={creating || !createTitle.trim() || !createCategoryId}
            startIcon={creating ? <CircularProgress size={14} color="inherit" /> : undefined}
            sx={{ textTransform: "none", borderRadius: 1.5, fontWeight: 600 }}>
            {creating ? t("common.creating") : t("blog.posts.createAndEdit")}
          </Button>
        </DialogActions>
      </Dialog>
      <Snackbar
        open={snack.open}
        autoHideDuration={4000}
        onClose={() => setSnack((p) => ({ ...p, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        <Alert onClose={() => setSnack((p) => ({ ...p, open: false }))} severity={snack.severity} sx={{ borderRadius: 1.5 }}>
          {snack.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
