"use client";

import React, { useState, useEffect, useMemo } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MenuItem from "@mui/material/MenuItem";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Snackbar from "@mui/material/Snackbar";
import Skeleton from "@mui/material/Skeleton";
import Divider from "@mui/material/Divider";
import Collapse from "@mui/material/Collapse";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { withLocalePrefix } from "@/lib/redirects";
import { useLocale, useTranslations } from "next-intl";
import { blogCommentService } from "@/services/blogCommentService";
import { ApiError } from "@/lib/api-client";
import { formatBlogDateTime } from "@/lib/blog-utils";
import type { BlogCommentAdmin, BlogCommentUpdateRequest } from "@/types/blog";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SaveIcon from "@mui/icons-material/Save";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import CloseIcon from "@mui/icons-material/Close";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import UpdateIcon from "@mui/icons-material/Update";
import PersonOutlinedIcon from "@mui/icons-material/PersonOutlined";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import ChatBubbleOutlineOutlinedIcon from "@mui/icons-material/ChatBubbleOutlineOutlined";
import BlogRichTextEditor from "./BlogRichTextEditor";
import DeleteConfirmDialog from "@/components/common/DeleteConfirmDialog";
import { JalaliDateTimePicker } from "@/components/common/JalaliDatePicker";

interface WebsiteBlogCommentDetailProps {
  id: number;
}

const statusConfig = {
  pending: { label: "common.pending", color: "#d97706", bg: "rgba(245, 158, 11, 0.12)" },
  approved: { label: "common.approved", color: "#059669", bg: "rgba(5, 150, 105, 0.12)" },
  rejected: { label: "common.rejected", color: "#dc2626", bg: "rgba(239, 68, 68, 0.1)" },
};

function toDatetimeLocal(iso: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  } catch {
    return "";
  }
}

function fromDatetimeLocal(value: string): string | null {
  if (!value) return null;
  try {
    return new Date(value).toISOString();
  } catch {
    return null;
  }
}

const sidebarButtonSx = {
  justifyContent: "center",
  textTransform: "none",
  fontWeight: 600,
  fontSize: "0.8125rem",
  py: 1.2,
  px: 1.5,
  minHeight: 42,
  borderRadius: 2,
  boxShadow: "none",
  border: "1px solid transparent",
  "& .MuiButton-startIcon": { marginInlineEnd: 0.75, marginInlineStart: 0, mr: 0, ml: 0 },
};

const approveButtonSx = {
  ...sidebarButtonSx,
  bgcolor: "rgba(5, 150, 105, 0.12)",
  color: "#059669",
  "&:hover": { bgcolor: "rgba(5, 150, 105, 0.22)", boxShadow: "none" },
};

const rejectButtonSx = {
  ...sidebarButtonSx,
  bgcolor: "rgba(220, 38, 38, 0.1)",
  color: "#dc2626",
  "&:hover": { bgcolor: "rgba(220, 38, 38, 0.18)", boxShadow: "none" },
};

const editButtonSx = {
  ...sidebarButtonSx,
  gridColumn: "span 2",
  bgcolor: "rgba(124, 58, 237, 0.1)",
  color: "#7c3aed",
  "&:hover": { bgcolor: "rgba(124, 58, 237, 0.18)", boxShadow: "none" },
};

const saveButtonSx = {
  ...sidebarButtonSx,
  bgcolor: "#7c3aed",
  color: "#fff",
  "&:hover": { bgcolor: "#6d28d9", boxShadow: "none" },
  "&.Mui-disabled": { bgcolor: "rgba(124, 58, 237, 0.35)", color: "#fff" },
};

const cancelButtonSx = {
  ...sidebarButtonSx,
  bgcolor: "action.hover",
  color: "text.secondary",
  "&:hover": { bgcolor: "action.selected", boxShadow: "none" },
};

const deleteButtonSx = {
  ...sidebarButtonSx,
  gridColumn: "span 2",
  bgcolor: "rgba(220, 38, 38, 0.08)",
  color: "#dc2626",
  "&:hover": { bgcolor: "rgba(220, 38, 38, 0.16)", boxShadow: "none" },
};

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
        <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "text.secondary", fontSize: "0.7rem" }}>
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

export default function WebsiteBlogCommentDetail({ id }: WebsiteBlogCommentDetailProps) {
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const [comment, setComment] = useState<BlogCommentAdmin | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" }>({
    open: false,
    message: "",
    severity: "success",
  });

  const [name, setName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [body, setBody] = useState("");
  const [status, setStatus] = useState<"pending" | "approved" | "rejected">("pending");
  const [createdAt, setCreatedAt] = useState("");

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    blogCommentService
      .getAdmin(locale, id)
      .then((res) => {
        if (!cancelled) {
          const c = res.data;
          setComment(c);
          setName(c.name);
          setLastName(c.last_name);
          setEmail(c.email);
          setBody(c.body || "");
          setStatus(c.status);
          setCreatedAt(toDatetimeLocal(c.created_at));
        }
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : t("blog.comments.errors.loadOne"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, id, t]);

  const hasChanges = useMemo(() => {
    if (!comment) return false;
    return (
      name !== comment.name ||
      email !== comment.email ||
      body !== (comment.body || "") ||
      status !== comment.status ||
      createdAt !== toDatetimeLocal(comment.created_at)
    );
  }, [comment, name, email, body, status, createdAt]);

  const handleSave = async () => {
    if (!comment) return;
    setSaving(true);
    setError(null);
    try {
      const payload: BlogCommentUpdateRequest = {
        name,
        email: email.trim() || undefined,
        body,
        status,
      };
      const nextCreatedAt = fromDatetimeLocal(createdAt);
      if (nextCreatedAt && createdAt !== toDatetimeLocal(comment.created_at)) {
        payload.created_at = nextCreatedAt;
      }
      const res = await blogCommentService.update(locale, id, payload);
      setComment(res.data);
      setCreatedAt(toDatetimeLocal(res.data.created_at));
      setIsEditMode(false);
      setSnack({ open: true, message: t("blog.comments.updated"), severity: "success" });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("blog.comments.errors.update"));
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("common.saveFailed"), severity: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handleApprove = async () => {
    if (!comment || comment.status !== "pending") return;
    setActionLoading(true);
    try {
      const res = await blogCommentService.approve(locale, id);
      setComment(res.data);
      setStatus("approved");
      setSnack({ open: true, message: t("blog.comments.approved"), severity: "success" });
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("blog.comments.errors.approve"), severity: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async () => {
    if (!comment || comment.status !== "pending") return;
    setActionLoading(true);
    try {
      const res = await blogCommentService.reject(locale, id);
      setComment(res.data);
      setStatus("rejected");
      setSnack({ open: true, message: t("blog.comments.rejected"), severity: "success" });
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("blog.comments.errors.reject"), severity: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDeleteConfirm = async () => {
    setActionLoading(true);
    try {
      await blogCommentService.delete(locale, id);
      setSnack({ open: true, message: t("blog.comments.deleted"), severity: "success" });
      setDeleteDialogOpen(false);
      window.location.href = withLocalePrefix(PageUrls.WebsiteDashboard.BlogComments, locale);
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("common.deleteFailed"), severity: "error" });
    } finally {
      setActionLoading(false);
    }
  };

  const cancelEdit = () => {
    if (comment) {
      setName(comment.name);
      setLastName(comment.last_name);
      setEmail(comment.email);
      setBody(comment.body || "");
      setStatus(comment.status);
      setCreatedAt(toDatetimeLocal(comment.created_at));
    }
    setIsEditMode(false);
  };

  if (loading) {
    return (
      <Box sx={{ display: "flex", flexDirection: { xs: "column", lg: "row" }, gap: 2.5, alignItems: "flex-start" }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Box className="wd-card" sx={{ bgcolor: "background.paper", border: "1px solid", borderColor: "divider", borderRadius: 2, p: 3, mb: 2.5 }}>
            <Skeleton width="60%" height={32} sx={{ mb: 2 }} />
            <Skeleton width="40%" height={24} sx={{ mb: 2 }} />
            <Skeleton variant="rounded" height={200} />
          </Box>
        </Box>
        <Box sx={{ width: { lg: 292 }, flexShrink: 0 }}>
          <Box className="wd-card" sx={{ bgcolor: "background.paper", border: "1px solid", borderColor: "divider", borderRadius: 2, overflow: "hidden" }}>
            {[80, 100, 80].map((h, i) => (
              <Box key={i} sx={{ p: 2.5, borderBottom: i < 2 ? "1px solid" : "none", borderColor: "divider" }}>
                <Skeleton width="40%" height={16} sx={{ mb: 1.5 }} />
                <Skeleton variant="rounded" height={h - 40} />
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    );
  }

  if (error && !comment) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }} onClose={() => setError(null)}>
        {error}
      </Alert>
    );
  }

  if (!comment) return null;

  const statusCfg = statusConfig[comment.status];

  return (
    <>
      {/* ─── Top bar: back + breadcrumb only ─────────────────────────────── */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0, mb: 2.5 }}>
        <Button
          component={Link}
          href={PageUrls.WebsiteDashboard.BlogComments}
          startIcon={<ArrowBackIcon sx={{ fontSize: "1.1rem" }} />}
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
          {t("blog.comments.title")}
        </Button>
        <Typography variant="body2" sx={{ color: "text.disabled", fontSize: "0.8rem" }}>/</Typography>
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
          {t("blog.comments.by", { name: `${comment.name} ${comment.last_name}` })}
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2, borderRadius: 1.5 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* ─── Two-column layout: main stretches to match sidebar height ────── */}
      <Box sx={{ display: "flex", flexDirection: { xs: "column", lg: "row" }, gap: 2.5, alignItems: "stretch" }}>
        {/* ─── Main content ─────────────────────────────────────────────── */}
        <Box sx={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", minHeight: { lg: 0 } }}>
          <Box
            className="wd-card"
            sx={{
              flex: 1,
              minHeight: { lg: "100%" },
              display: "flex",
              flexDirection: "column",
              bgcolor: "background.paper",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 2,
              p: { xs: 2.5, sm: 3 },
            }}
          >
            {!isEditMode ? (
              <>
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 3, mb: 2 }}>
                  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25 }}>
                    <PersonOutlinedIcon sx={{ fontSize: "1.1rem", color: "text.disabled", mt: 0.2 }} />
                    <Box>
                      <Typography variant="caption" sx={{ color: "text.disabled", fontWeight: 600, textTransform: "uppercase", fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                        {t("common.author")}
                      </Typography>
                      <Typography sx={{ fontSize: "0.875rem", fontWeight: 500 }}>
                        {comment.name} {comment.last_name}
                      </Typography>
                    </Box>
                  </Box>
                  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25 }}>
                    <EmailOutlinedIcon sx={{ fontSize: "1.1rem", color: "text.disabled", mt: 0.2 }} />
                    <Box>
                      <Typography variant="caption" sx={{ color: "text.disabled", fontWeight: 600, textTransform: "uppercase", fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                        {t("common.email")}
                      </Typography>
                      <Typography sx={{ fontSize: "0.875rem" }}>{comment.email}</Typography>
                    </Box>
                  </Box>
                </Box>
                {comment.blog && (
                  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25, mb: 2 }}>
                    <ArticleOutlinedIcon sx={{ fontSize: "1.1rem", color: "text.disabled", mt: 0.2 }} />
                    <Box>
                      <Typography variant="caption" sx={{ color: "text.disabled", fontWeight: 600, textTransform: "uppercase", fontSize: "0.7rem", letterSpacing: "0.05em", display: "block" }}>
                        {t("common.post")}
                      </Typography>
                      <Typography
                        component={Link}
                        href={PageUrls.WebsiteDashboard.BlogEdit(comment.blog_id)}
                        sx={{ fontSize: "0.875rem", color: "primary.main", fontWeight: 500, "&:hover": { textDecoration: "underline" } }}
                      >
                        {comment.blog.title}
                      </Typography>
                    </Box>
                  </Box>
                )}
                <Divider sx={{ my: 2 }} />
                <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
                  <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25, mb: 0.5, flexShrink: 0 }}>
                    <ChatBubbleOutlineOutlinedIcon sx={{ fontSize: "1.1rem", color: "text.disabled", mt: 0.2 }} />
                    <Typography variant="caption" sx={{ color: "text.disabled", fontWeight: 600, textTransform: "uppercase", fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                      {t("common.comment")}
                    </Typography>
                  </Box>
                  <Box
                    className="blog-body"
                    sx={{
                      flex: 1,
                      minHeight: 0,
                      overflow: "auto",
                      "& p": { mb: 1 },
                      "& ul, & ol": { pl: 2 },
                      fontSize: "0.875rem",
                      color: "text.secondary",
                      lineHeight: 1.6,
                    }}
                    dangerouslySetInnerHTML={{ __html: comment.body || "" }}
                  />
                </Box>
              </>
            ) : (
              <>
                <Box sx={{ display: "flex", flexDirection: "column", gap: 2, mb: 2 }}>
                  <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
                    <TextField
                      label={t("common.name")}
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      size="small"
                      fullWidth
                      sx={{ flex: 1, minWidth: 120, "& .MuiOutlinedInput-root": { borderRadius: 1.5, fontSize: "0.875rem", "& fieldset": { borderColor: "divider" } } }}
                    />
                    <TextField
                      label={t("common.email")}
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      size="small"
                      fullWidth
                      InputLabelProps={{ shrink: true }}
                      sx={{ flex: 1, minWidth: 120, "& .MuiOutlinedInput-root": { borderRadius: 1.5, fontSize: "0.875rem", "& fieldset": { borderColor: "divider" } } }}
                    />
                  </Box>
                </Box>
                <Divider sx={{ my: 2 }} />
                <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1 }}>
                  <ChatBubbleOutlineOutlinedIcon sx={{ fontSize: "1rem", color: "text.disabled" }} />
                  <Typography variant="caption" sx={{ color: "text.disabled", fontWeight: 600, textTransform: "uppercase", fontSize: "0.7rem", letterSpacing: "0.05em" }}>
                    {t("common.comment")}
                  </Typography>
                </Box>
                <Box sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column" }}>
                  <BlogRichTextEditor
                    key={`edit-${id}`}
                    value={body}
                    onChange={setBody}
                    placeholder={t("blog.comments.textPlaceholder")}
                    minHeight={240}
                  />
                </Box>
              </>
            )}
          </Box>
        </Box>

        {/* ─── Sidebar ──────────────────────────────────────────────────── */}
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
          {/* Status at top */}
          <SidebarSection title={t("common.status")} defaultOpen={true}>
            {!isEditMode ? (
              <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
                <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: statusCfg.color, flexShrink: 0 }} />
                <Typography sx={{ fontSize: "0.875rem", fontWeight: 600, color: statusCfg.color }}>
                  {t(statusCfg.label)}
                </Typography>
              </Box>
            ) : (
              <FormControl fullWidth size="small" sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5, fontSize: "0.875rem", "& fieldset": { borderColor: "divider" } } }}>
                <InputLabel id="comment-status-label">{t("common.status")}</InputLabel>
                <Select
                  labelId="comment-status-label"
                  label={t("common.status")}
                  value={status}
                  onChange={(e) => setStatus(e.target.value as "pending" | "approved" | "rejected")}
                >
                  <MenuItem value="pending">{t("common.pending")}</MenuItem>
                  <MenuItem value="approved">{t("common.approved")}</MenuItem>
                  <MenuItem value="rejected">{t("common.rejected")}</MenuItem>
                </Select>
              </FormControl>
            )}
          </SidebarSection>

          {/* Actions: multi-column buttons to save space */}
          <SidebarSection title={t("common.actions")} defaultOpen={true}>
            <Box sx={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1.25 }}>
              {!isEditMode ? (
                <>
                  {comment.status === "pending" && (
                    <>
                      <Button
                        variant="contained"
                        size="small"
                        disabled={actionLoading}
                        disableElevation
                        startIcon={
                          actionLoading ? (
                            <CircularProgress size={16} color="inherit" />
                          ) : (
                            <CheckCircleOutlineIcon sx={{ fontSize: "1.15rem" }} />
                          )
                        }
                        onClick={handleApprove}
                        sx={approveButtonSx}
                      >
                        {t("common.approve")}
                      </Button>
                      <Button
                        variant="contained"
                        size="small"
                        disabled={actionLoading}
                        disableElevation
                        startIcon={<CancelOutlinedIcon sx={{ fontSize: "1.15rem" }} />}
                        onClick={handleReject}
                        sx={rejectButtonSx}
                      >
                        {t("common.reject")}
                      </Button>
                    </>
                  )}
                  <Button
                    variant="contained"
                    size="small"
                    disableElevation
                    startIcon={<EditOutlinedIcon sx={{ fontSize: "1.15rem" }} />}
                    onClick={() => setIsEditMode(true)}
                    sx={editButtonSx}
                  >
                    {t("blog.comments.edit")}
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    variant="contained"
                    size="small"
                    disabled={saving || !hasChanges}
                    disableElevation
                    startIcon={
                      saving ? (
                        <CircularProgress size={16} color="inherit" />
                      ) : (
                        <SaveIcon sx={{ fontSize: "1.15rem" }} />
                      )
                    }
                    onClick={handleSave}
                    sx={saveButtonSx}
                  >
                    {saving ? t("common.saving") : t("common.save")}
                  </Button>
                  <Button
                    variant="contained"
                    size="small"
                    disableElevation
                    startIcon={<CloseIcon sx={{ fontSize: "1.15rem" }} />}
                    onClick={cancelEdit}
                    sx={cancelButtonSx}
                  >
                    {t("common.cancel")}
                  </Button>
                </>
              )}
              <Button
                variant="contained"
                size="small"
                disabled={actionLoading}
                disableElevation
                startIcon={<DeleteOutlineIcon sx={{ fontSize: "1.15rem" }} />}
                onClick={() => setDeleteDialogOpen(true)}
                sx={deleteButtonSx}
              >
                {t("blog.comments.delete")}
              </Button>
            </Box>
          </SidebarSection>

          <SidebarSection title={t("common.dates")} defaultOpen={true}>
            <Box sx={{ display: "flex", flexDirection: "column", gap: 1.5 }}>
              {isEditMode ? (
                <JalaliDateTimePicker
                  label={t("common.created")}
                  value={createdAt}
                  onChange={setCreatedAt}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5, fontSize: "0.875rem", "& fieldset": { borderColor: "divider" } } }}
                />
              ) : (
                <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25 }}>
                  <CalendarTodayOutlinedIcon sx={{ fontSize: "1rem", color: "text.disabled", mt: 0.15 }} />
                  <Box>
                    <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem", display: "block" }}>
                      {t("common.created")}
                    </Typography>
                    <Typography sx={{ fontSize: "0.8125rem", fontWeight: 500 }}>
                      {formatBlogDateTime(comment.created_at, locale) || "—"}
                    </Typography>
                  </Box>
                </Box>
              )}
              <Box sx={{ display: "flex", alignItems: "flex-start", gap: 1.25 }}>
                <UpdateIcon sx={{ fontSize: "1rem", color: "text.disabled", mt: 0.15 }} />
                <Box>
                  <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem", display: "block" }}>
                    {t("common.updated")}
                  </Typography>
                  <Typography sx={{ fontSize: "0.8125rem", fontWeight: 500 }}>
                    {formatBlogDateTime(comment.updated_at, locale) || "—"}
                  </Typography>
                </Box>
              </Box>
            </Box>
          </SidebarSection>
          {hasChanges && isEditMode && (
            <Box className="wd-warning-banner" sx={{ px: 2.5, py: 1.5, bgcolor: "warning.50", borderTop: "1px solid", borderColor: "warning.100" }}>
              <Typography variant="caption" sx={{ color: "warning.dark", fontWeight: 500, fontSize: "0.75rem" }}>
                {t("common.unsavedChanges")}
              </Typography>
            </Box>
          )}
        </Box>
      </Box>

      <DeleteConfirmDialog
        open={deleteDialogOpen}
        title={t("blog.comments.deleteTitle")}
        message={t("blog.comments.deleteMessage")}
        onClose={() => setDeleteDialogOpen(false)}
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
