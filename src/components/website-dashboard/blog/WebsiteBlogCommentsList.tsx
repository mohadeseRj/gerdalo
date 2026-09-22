"use client";

import React, { useState, useEffect, useCallback } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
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
import Alert from "@mui/material/Alert";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MenuItem from "@mui/material/MenuItem";
import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import Snackbar from "@mui/material/Snackbar";
import CircularProgress from "@mui/material/CircularProgress";
import { Link } from "@/i18n/routing";
import { useTheme } from "@mui/material/styles";
import ChatBubbleOutlineIcon from "@mui/icons-material/ChatBubbleOutline";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import KeyboardArrowLeft from "@mui/icons-material/KeyboardArrowLeft";
import KeyboardArrowRight from "@mui/icons-material/KeyboardArrowRight";
import { blogCommentService } from "@/services/blogCommentService";
import { blogAdminService } from "@/services/blogAdminService";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import { PageUrls } from "@/lib/pages";
import { formatBlogDate } from "@/lib/blog-utils";
import type { BlogCommentAdmin } from "@/types/blog";
import type { Blog } from "@/types/blog";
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
      <IconButton
        onClick={(e) => onPageChange(e, page + 1)}
        disabled={page >= Math.ceil(count / rowsPerPage) - 1}
        size="small"
        sx={{ borderRadius: 1 }}
      >
        {theme.direction === "rtl" ? <KeyboardArrowLeft fontSize="small" /> : <KeyboardArrowRight fontSize="small" />}
      </IconButton>
    </Box>
  );
}

function stripHtml(html: string, maxLen: number): string {
  const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen) + "…";
}

function StatusChip({ status }: { status: "pending" | "approved" | "rejected" }) {
  const t = useTranslations("common.dashboard");
  const config = {
    pending: { label: t("common.pending"), bg: "rgba(245, 158, 11, 0.12)", color: "#d97706" },
    approved: { label: t("common.approved"), bg: "rgba(5, 150, 105, 0.12)", color: "#059669" },
    rejected: { label: t("common.rejected"), bg: "rgba(239, 68, 68, 0.1)", color: "#dc2626" },
  }[status];
  return (
    <Box
      sx={{
        display: "inline-flex",
        alignItems: "center",
        px: 1.25,
        py: 0.35,
        borderRadius: 5,
        bgcolor: config.bg,
      }}
    >
      <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, color: config.color, letterSpacing: "0.03em" }}>
        {config.label}
      </Typography>
    </Box>
  );
}

function StatCard({
  label,
  value,
  icon,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
}) {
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
      }}
    >
      <Box sx={{ color: "text.disabled", display: "flex", alignItems: "center" }}>{icon}</Box>
      <Box>
        <Typography sx={{ fontSize: "1.25rem", fontWeight: 700, color: "text.primary", lineHeight: 1.2 }}>
          {value}
        </Typography>
        <Typography sx={{ fontSize: "0.7rem", color: "text.disabled", fontWeight: 500, textTransform: "uppercase", letterSpacing: "0.06em" }}>
          {label}
        </Typography>
      </Box>
    </Box>
  );
}

export default function WebsiteBlogCommentsList() {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [comments, setComments] = useState<BlogCommentAdmin[]>([]);
  const [loading, setLoading] = useState(true);
  const [total, setTotal] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(15);
  const [statusFilter, setStatusFilter] = useState<"pending" | "approved" | "rejected" | "">("");
  const [blogIdFilter, setBlogIdFilter] = useState<number | "">("");
  const [selectedBlog, setSelectedBlog] = useState<Blog | null>(null);
  const [blogSearchInput, setBlogSearchInput] = useState("");
  const [blogOptions, setBlogOptions] = useState<Blog[]>([]);
  const [blogSearchLoading, setBlogSearchLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState<number | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [commentToDelete, setCommentToDelete] = useState<BlogCommentAdmin | null>(null);
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" }>({
    open: false,
    message: "",
    severity: "success",
  });

  const fetchComments = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await blogCommentService.listAdmin(locale, {
        per_page: rowsPerPage,
        page: page + 1,
        status: statusFilter || undefined,
        blog_id: blogIdFilter === "" ? undefined : blogIdFilter,
      });
      setComments(res.data.data as BlogCommentAdmin[]);
      setTotal(res.data.total);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("blog.comments.errors.load"));
      setComments([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  };

  const searchBlogs = useCallback(
    (query: string) => {
      if (query.trim().length < 2) {
        setBlogOptions([]);
        return;
      }
      setBlogSearchLoading(true);
      blogAdminService
        .list(locale, { search: query.trim(), per_page: 20 })
        .then((res) => setBlogOptions(res.data.data ?? []))
        .catch(() => setBlogOptions([]))
        .finally(() => setBlogSearchLoading(false));
    },
    [locale]
  );

  useEffect(() => {
    const t = setTimeout(() => searchBlogs(blogSearchInput), 300);
    return () => clearTimeout(t);
  }, [blogSearchInput, searchBlogs]);

  useEffect(() => {
    fetchComments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale, page, rowsPerPage, statusFilter, blogIdFilter]);

  const handleDeleteConfirm = async () => {
    if (!commentToDelete) return;
    setActionLoading(commentToDelete.id);
    try {
      await blogCommentService.delete(locale, commentToDelete.id);
      setSnack({ open: true, message: t("blog.comments.deleted"), severity: "success" });
      setDeleteDialogOpen(false);
      setCommentToDelete(null);
      fetchComments();
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("common.deleteFailed"), severity: "error" });
    } finally {
      setActionLoading(null);
    }
  };

  return (
    <>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
        <Box sx={{ display: "flex", gap: 1.5, flexWrap: "wrap" }}>
          <StatCard
            label={t("common.total")}
            value={loading && total === 0 ? "—" : total}
            icon={<ChatBubbleOutlineIcon sx={{ fontSize: "1.35rem" }} />}
          />
        </Box>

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
              px: { xs: 2, sm: 2.5 },
              py: 2,
              display: "flex",
              alignItems: "center",
              gap: 2,
              flexWrap: "wrap",
              borderBottom: "1px solid",
              borderColor: "divider",
            }}
          >
            <FormControl size="small" sx={{ minWidth: 140 }}>
              <InputLabel id="comment-status-label">{t("common.status")}</InputLabel>
              <Select
                labelId="comment-status-label"
                label={t("common.status")}
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as "" | "pending" | "approved" | "rejected");
                  setPage(0);
                }}
                sx={{ borderRadius: 1.5, fontSize: "0.875rem" }}
              >
                <MenuItem value="">{t("common.all")}</MenuItem>
                <MenuItem value="pending">{t("common.pending")}</MenuItem>
                <MenuItem value="approved">{t("common.approved")}</MenuItem>
                <MenuItem value="rejected">{t("common.rejected")}</MenuItem>
              </Select>
            </FormControl>
            <Autocomplete
              size="small"
              sx={{ minWidth: 220 }}
              getOptionLabel={(option) => (typeof option === "string" ? option : option.title)}
              options={
                selectedBlog && !blogOptions.some((b) => b.id === selectedBlog.id)
                  ? [selectedBlog, ...blogOptions]
                  : blogOptions
              }
              value={selectedBlog}
              inputValue={blogSearchInput}
              onInputChange={(_, value) => setBlogSearchInput(value)}
              onChange={(_, newValue: Blog | null) => {
                setSelectedBlog(newValue);
                setBlogIdFilter(newValue ? newValue.id : "");
                setPage(0);
              }}
              loading={blogSearchLoading}
              filterOptions={(x) => x}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              noOptionsText={blogSearchInput.length < 2 ? t("blog.comments.searchMinChars") : t("blog.posts.noneFound")}
              renderInput={(params) => (
                <TextField
                  {...params}
                  label={t("blog.comments.blogPost")}
                  placeholder={t("blog.comments.searchByTitle")}
                  sx={{
                    "& .MuiOutlinedInput-root": {
                      borderRadius: 1.5,
                      fontSize: "0.875rem",
                      "& fieldset": { borderColor: "divider" },
                    },
                  }}
                />
              )}
            />
          </Box>

          {error && (
            <Alert severity="error" sx={{ mx: 2.5, mt: 2, borderRadius: 1.5 }} onClose={() => setError(null)}>
              {error}
            </Alert>
          )}

          <TableContainer>
            <Table sx={{ minWidth: 600 }}>
              <TableHead>
                <TableRow className="wd-table-head-row">
                  {[t("common.author"), t("common.email"), t("common.blog"), t("common.comment"), t("common.status"), t("common.date"), ""].map((label, i) => (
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
                        ...(i === 6 && { width: 120, textAlign: "right" }),
                      }}
                    >
                      {label}
                    </TableCell>
                  ))}
                </TableRow>
              </TableHead>
              <TableBody>
                {loading ? (
                  Array.from({ length: Math.min(rowsPerPage, 5) }).map((_, i) => (
                    <TableRow key={i}>
                      <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                        <Skeleton width="80%" height={18} />
                      </TableCell>
                      <TableCell sx={{ py: "8px" }}><Skeleton width={140} /></TableCell>
                      <TableCell sx={{ py: "8px" }}><Skeleton width={120} /></TableCell>
                      <TableCell sx={{ py: "8px" }}><Skeleton width="60%" /></TableCell>
                      <TableCell sx={{ py: "8px" }}><Skeleton width={70} height={22} sx={{ borderRadius: 5 }} /></TableCell>
                      <TableCell sx={{ py: "8px" }}><Skeleton width={90} /></TableCell>
                      <TableCell sx={{ py: "8px" }} />
                    </TableRow>
                  ))
                ) : comments.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} sx={{ py: "8px", textAlign: "center" }}>
                      <ChatBubbleOutlineIcon sx={{ fontSize: "2.5rem", color: "text.disabled", mb: 1.5 }} />
                      <Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500 }}>
                        {statusFilter || blogIdFilter ? t("blog.comments.noFilterMatch") : t("blog.comments.empty")}
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  comments.map((c) => (
                    <TableRow
                      key={c.id}
                      sx={{
                        "&:last-child td": { borderBottom: 0 },
                        "&:hover": { bgcolor: "action.hover" },
                        transition: "background 0.15s",
                      }}
                    >
                      <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 } }}>
                        <Typography sx={{ fontSize: "0.875rem", fontWeight: 500, color: "text.primary" }}>
                          {c.name} {c.last_name}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        <Typography sx={{ fontSize: "0.8125rem", color: "text.secondary" }}>{c.email}</Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        {c.blog ? (
                          <Typography
                            component={Link}
                            href={PageUrls.WebsiteDashboard.BlogEdit(c.blog_id)}
                            sx={{
                              fontSize: "0.8125rem",
                              color: "primary.main",
                              textDecoration: "none",
                              "&:hover": { textDecoration: "underline" },
                              maxWidth: 180,
                              display: "block",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {c.blog.title}
                          </Typography>
                        ) : (
                          <Typography sx={{ fontSize: "0.8125rem", color: "text.disabled" }}>ID {c.blog_id}</Typography>
                        )}
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2, maxWidth: 220 }}>
                        <Typography
                          component={Link}
                          href={PageUrls.WebsiteDashboard.BlogCommentEdit(c.id)}
                          sx={{
                            fontSize: "0.8125rem",
                            color: "text.secondary",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            textDecoration: "none",
                            cursor: "pointer",
                            display: "block",
                            "&:hover": { color: "primary.main", textDecoration: "underline" },
                          }}
                          title={stripHtml(c.body, 200)}
                        >
                          {stripHtml(c.body, 60) || "—"}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        <StatusChip status={c.status} />
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: 2 }}>
                        <Typography sx={{ fontSize: "0.8125rem", color: "text.disabled", whiteSpace: "nowrap" }}>
                          {formatBlogDate(c.created_at, locale) || "—"}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ py: "8px", px: { xs: 2, sm: 2.5 }, textAlign: "right" }}>
                        {c.blog?.slug && (
                          <Tooltip title={t("blog.comments.openOnBlog")}>
                            <IconButton
                              component={Link}
                              href={`${PageUrls.Website.BlogPost(c.blog.slug)}#comment-${c.id}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              size="small"
                              sx={{
                                borderRadius: 1,
                                color: "text.secondary",
                                "&:hover": { color: "primary.main", bgcolor: "action.hover" },
                              }}
                            >
                              <OpenInNewIcon sx={{ fontSize: "1rem" }} />
                            </IconButton>
                          </Tooltip>
                        )}
                        <Tooltip title={t("common.view")}>
                          <IconButton
                            component={Link}
                            href={PageUrls.WebsiteDashboard.BlogCommentEdit(c.id)}
                            size="small"
                            sx={{
                              borderRadius: 1,
                              color: "text.secondary",
                              "&:hover": { color: "primary.main", bgcolor: "action.hover" },
                            }}
                          >
                            <VisibilityOutlinedIcon sx={{ fontSize: "1rem" }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title={t("common.delete")}>
                          <IconButton
                            size="small"
                            disabled={actionLoading === c.id}
                            onClick={() => {
                              setCommentToDelete(c);
                              setDeleteDialogOpen(true);
                            }}
                            sx={{
                              borderRadius: 1,
                              color: "text.secondary",
                              "&:hover": { color: "error.main", bgcolor: "error.50" },
                            }}
                          >
                            <DeleteOutlineIcon sx={{ fontSize: "1rem" }} />
                          </IconButton>
                        </Tooltip>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
              <TableFooter>
                <TableRow>
                  <TablePagination
                    rowsPerPageOptions={[15, 25, 50, 100]}
                    colSpan={7}
                    count={total}
                    rowsPerPage={rowsPerPage}
                    page={page}
                    onPageChange={(_, newPage) => setPage(newPage)}
                    onRowsPerPageChange={(e) => {
                      setRowsPerPage(Math.min(parseInt(e.target.value, 10), 100));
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
      </Box>

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        title={t("blog.comments.deleteTitle")}
        message={commentToDelete ? t("blog.comments.deleteMessage") : ""}
        onClose={() => {
          setDeleteDialogOpen(false);
          setCommentToDelete(null);
        }}
        onConfirm={handleDeleteConfirm}
      />

      <Snackbar
        open={snack.open}
        autoHideDuration={4000}
        onClose={() => setSnack((p) => ({ ...p, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert onClose={() => setSnack((p) => ({ ...p, open: false }))} severity={snack.severity} sx={{ borderRadius: 1.5 }}>
          {snack.message}
        </Alert>
      </Snackbar>
    </>
  );
}
