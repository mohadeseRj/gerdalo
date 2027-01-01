"use client";

import React, { useState, useEffect, useMemo, useRef } from "react";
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
import OutlinedInput from "@mui/material/OutlinedInput";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Divider from "@mui/material/Divider";
import Collapse from "@mui/material/Collapse";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { useLocale, useTranslations } from "next-intl";
import { blogAdminService } from "@/services/blogAdminService";
import { blogFaqService } from "@/services/blogFaqService";
import { ApiError } from "@/lib/api-client";
import type { Blog, BlogAuthor, BlogCategory, BlogTag, BlogFaqAdmin } from "@/types/blog";
import { authorService } from "@/services/authorService";
import DeleteConfirmDialog from "@/components/common/DeleteConfirmDialog";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SaveIcon from "@mui/icons-material/Save";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import AddPhotoAlternateIcon from "@mui/icons-material/AddPhotoAlternate";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import DragIndicatorIcon from "@mui/icons-material/DragIndicator";
import BlogRichTextEditor from "./BlogRichTextEditor";
import BlogProductPicker from "./BlogProductPicker";
import { parseFaqOrder } from "@/lib/blog-admin-form";
import { usePanelUnsaved } from "@/components/panel/usePanelUnsaved";
import { useAuth } from "@/contexts/AuthContext";
import { hasPermission } from "@/lib/permissions";
import { BlogSEOOverridePanel } from "./BlogSEOOverridePanel";
import type { SEOOverridePanelHandle } from "./SEOOverridePanel";
import { useRouter } from "@/lib/router";
import { JalaliDateTimePicker } from "@/components/common/JalaliDatePicker";

interface WebsiteBlogEditProps {
  id: number;
}

// Extended type to handle stable UI keys and prevent focus loss
type LocalFaq = BlogFaqAdmin & { _clientId: string };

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

function getPublishStatus(publishedAt: string | null): "draft" | "scheduled" | "published" {
  if (!publishedAt) return "draft";
  const d = new Date(publishedAt);
  if (isNaN(d.getTime())) return "draft";
  return d > new Date() ? "scheduled" : "published";
}

const statusConfig = {
  draft: { label: "common.draft", color: "#4B5563", bg: "#F3F4F6", border: "#E5E7EB" },
  scheduled: { label: "common.scheduled", color: "#D97706", bg: "#FEF3C7", border: "#FDE68A" },
  published: { label: "common.published", color: "#059669", bg: "#D1FAE5", border: "#A7F3D0" },
};

// ─── Reusable Card Style ───────────────────────────────────────────────────
const cardStyle = {
  bgcolor: "background.paper",
  borderRadius: 3,
  boxShadow: "0px 2px 8px rgba(0,0,0,0.04), 0px 1px 2px rgba(0,0,0,0.02)",
  border: "1px solid",
  borderColor: "grey.200",
  overflow: "hidden",
};

// ─── Sidebar Section Component ──────────────────────────────────────────────
function SidebarSection({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <Box sx={{ borderBottom: "1px solid", borderColor: "divider", "&:last-child": { borderBottom: "none" } }}>
      <Box
        className="wd-sidebar-section-header"
        onClick={() => setOpen((o) => !o)}
        sx={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          px: 2.5,
          py: 2,
          cursor: "pointer",
          userSelect: "none",
          transition: "background-color 0.2s",
          "&:hover": { bgcolor: "action.hover" },
        }}>
        <Typography component="div" variant="subtitle2" sx={{ fontWeight: 600, color: "text.primary", fontSize: "0.85rem" }}>
          {title}
        </Typography>
        <ExpandMoreIcon
          sx={{
            fontSize: "1.2rem",
            color: "text.secondary",
            transform: open ? "rotate(180deg)" : "rotate(0deg)",
            transition: "transform 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        />
      </Box>
      <Collapse in={open}>
        <Box sx={{ px: 2.5, pb: 2.5, pt: 0.5 }}>{children}</Box>
      </Collapse>
    </Box>
  );
}

// ─── Extracted FAQ Item Component (Fixes Focus Bug) ─────────────────────────
function FaqItem({
  initialFaq,
  locale,
  blogId,
  onDeleteRequest,
  onSnack,
  onSaved,
}: {
  initialFaq: LocalFaq;
  locale: string;
  blogId: number;
  onDeleteRequest: (faq: LocalFaq) => void;
  onSnack: (msg: string, severity: "success" | "error") => void;
  onSaved: (updatedFaq: LocalFaq) => void;
}) {
  const t = useTranslations("common.dashboard");
  const [title, setTitle] = useState(initialFaq.title);
  const [body, setBody] = useState(initialFaq.body || "");
  const [sortOrder, setSortOrder] = useState(String(initialFaq.sort_order ?? ""));
  const [isActive, setIsActive] = useState(initialFaq.is_active);
  const [saving, setSaving] = useState(false);

  // Used to compare if we need to save on blur
  const lastSavedTitle = useRef(initialFaq.title);
  const lastSavedBody = useRef(initialFaq.body || "");
  const isNew = initialFaq.id < 0;

  const handleBlurSave = async () => {
    const currentTitle = title.trim();
    const currentBody = body.trim();
    const position = parseFaqOrder(sortOrder);

    // Prevent saving if nothing changed or title is empty
    if (!currentTitle || position === undefined || saving) return;
    if (currentTitle === lastSavedTitle.current && currentBody === lastSavedBody.current && isActive === initialFaq.is_active && position === initialFaq.sort_order) {
      return;
    }

    setSaving(true);
    try {
      if (isNew) {
        const res = await blogFaqService.createAdmin(locale, {
          type: "blog",
          entity_id: blogId,
          title: currentTitle,
          body: currentBody,
          is_active: isActive,
          sort_order: position,
        });
        lastSavedTitle.current = currentTitle;
        lastSavedBody.current = currentBody;
        onSaved({ ...res.data, _clientId: initialFaq._clientId });
        onSnack(t("blog.faq.created"), "success");
      } else {
        const res = await blogFaqService.updateAdmin(locale, initialFaq.id, {
          title: currentTitle,
          body: currentBody,
          is_active: isActive,
          sort_order: position,
        });
        lastSavedTitle.current = currentTitle;
        lastSavedBody.current = currentBody;
        onSaved({ ...res.data, _clientId: initialFaq._clientId });
        onSnack(t("blog.faq.updated"), "success");
      }
    } catch (err) {
      onSnack(err instanceof ApiError ? err.message : t("blog.faq.errors.save"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (e: any) => {
    const nextActive = e.target.value === "active";
    setIsActive(nextActive);

    // If it's a new unsaved FAQ, just keep the state local until text is entered
    if (isNew) return;

    setSaving(true);
    try {
      const res = await blogFaqService.updateAdmin(locale, initialFaq.id, { is_active: nextActive });
      onSaved({ ...res.data, _clientId: initialFaq._clientId });
      onSnack(nextActive ? t("blog.faq.activated") : t("blog.faq.deactivated"), "success");
    } catch (err) {
      onSnack(err instanceof ApiError ? err.message : t("blog.faq.errors.status"), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Box
      sx={{
        borderRadius: 2.5,
        border: "1px solid",
        borderColor: isActive ? "grey.300" : "grey.200",
        bgcolor: isActive ? "background.paper" : "grey.50",
        p: 2,
        display: "flex",
        flexDirection: "column",
        gap: 1.5,
        position: "relative",
        transition: "all 0.2s",
        boxShadow: "0px 1px 3px rgba(0,0,0,0.02)",
        "&:hover": { boxShadow: "0px 2px 6px rgba(0,0,0,0.04)" },
      }}>
      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", gap: 1.5 }}>
        <TextField
          label={t("blog.faq.question")}
          fullWidth
          size="small"
          value={title}
          disabled={saving}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={handleBlurSave}
          InputProps={{ sx: { borderRadius: 2, fontSize: "0.875rem", bgcolor: "background.paper" } }}
        />
        <TextField
          label={t("blog.faq.answer")}
          multiline
          minRows={2}
          value={body}
          disabled={saving}
          onChange={(e) => setBody(e.target.value)}
          onBlur={handleBlurSave}
          InputProps={{ sx: { borderRadius: 2, fontSize: "0.875rem", bgcolor: "background.paper" } }}
        />
        <TextField size="small" label={t("blog.faq.sortOrder")} value={sortOrder} disabled={saving}
          slotProps={{ htmlInput: { inputMode: "numeric", dir: "ltr" } }}
          error={parseFaqOrder(sortOrder) === undefined}
          helperText={parseFaqOrder(sortOrder) === undefined ? t("blog.faq.invalidSortOrder") : undefined}
          onChange={event => setSortOrder(event.target.value)} onBlur={handleBlurSave} />
      </Box>

      <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", pl: 4 }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
          {/* <FormControl size="small" sx={{ minWidth: 120 }}>
            <Select
              value={isActive ? "active" : "inactive"}
              onChange={handleStatusChange}
              sx={{
                borderRadius: 2,
                fontSize: "0.8125rem",
                bgcolor: "background.paper",
                "& .MuiOutlinedInput-notchedOutline": { borderColor: "grey.300" },
              }}>
              <MenuItem value="active" sx={{ fontSize: "0.875rem" }}>
                Active
              </MenuItem>
              <MenuItem value="inactive" sx={{ fontSize: "0.875rem" }}>
                Inactive
              </MenuItem>
            </Select>
          </FormControl> */}
          {saving && <Typography sx={{ fontSize: "0.75rem", color: "text.secondary", fontStyle: "italic" }}>{t("common.saving")}</Typography>}
        </Box>
        <Button
          size="small"
          color="error"
          variant="outlined"
          startIcon={<DeleteOutlineIcon fontSize="small" />}
          onClick={() => onDeleteRequest(initialFaq)}
          sx={{ borderRadius: 2, textTransform: "none", fontWeight: 600 }}>
          {t("common.delete")}
        </Button>
      </Box>
    </Box>
  );
}

// ─── Main Editor Component ──────────────────────────────────────────────────
export default function WebsiteBlogEdit({ id }: WebsiteBlogEditProps) {
  const interfaceText = useTranslations("panel.interfaceLabels");
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const seoRef = useRef<SEOOverridePanelHandle>(null);

  // States
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [redirectTo, setRedirectTo] = useState("");
  const [redirectCode, setRedirectCode] = useState<307 | 308>(308);
  const [redirectError, setRedirectError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState<string | null>(null);
  const [snack, setSnack] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" }>({
    open: false,
    message: "",
    severity: "success",
  });

  const [blog, setBlog] = useState<Blog | null>(null);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [authors, setAuthors] = useState<BlogAuthor[]>([]);
  const [tags, setTags] = useState<BlogTag[]>([]);
  const [blogsForRelated, setBlogsForRelated] = useState<Blog[]>([]);

  const [title, setTitle] = useState("");
  const [slug, setSlug] = useState("");
  const [summary, setSummary] = useState("");
  const [blogCategoryId, setBlogCategoryId] = useState<number | "">("");
  const [authorId, setAuthorId] = useState<number | "">("");
  const [blogTagIds, setBlogTagIds] = useState<number[]>([]);
  const [publishedAt, setPublishedAt] = useState("");
  const [contentLocale, setContentLocale] = useState<Blog["locale"]>("fa");
  const [relatedBlogIds, setRelatedBlogIds] = useState<number[]>([]);
  const [productIds, setProductIds] = useState<number[]>([]);
  const { user } = useAuth();
  const canPublish = hasPermission(user?.permissions, "blog.posts.publish");
  const [body, setBody] = useState("");

  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoDeleting, setPhotoDeleting] = useState(false);
  const [publishToggling, setPublishToggling] = useState(false);
  const [mainTab, setMainTab] = useState<"content" | "faq" | "seo">("content");
  const [seoDirty, setSeoDirty] = useState(false);

  // FAQs
  const [faqs, setFaqs] = useState<LocalFaq[]>([]);
  const [faqLoading, setFaqLoading] = useState(false);
  const [faqToDelete, setFaqToDelete] = useState<LocalFaq | null>(null);
  const [faqDeletingId, setFaqDeletingId] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    Promise.all([
      blogAdminService.get(locale, id),
      blogAdminService.listCategories(locale, { per_page: 100 }),
      blogAdminService.listTags(locale, { per_page: 100 }),
      blogAdminService.list(locale, { per_page: 100, status: "published" }),
      blogFaqService.listAdmin(locale, { type: "blog", entity_id: id, per_page: 100 }),
      authorService.listAdmin(locale, { per_page: 100 }),
    ])
      .then(([blogRes, catRes, tagRes, blogsRes, faqRes, authorsRes]) => {
        if (cancelled) return;
        const b = blogRes.data;
        setBlog(b);
        setTitle(b.title);
        setSlug(b.slug);
        setSummary(b.summary || "");
        setBlogCategoryId(b.category?.id ?? "");
        setAuthorId(b.author?.id ?? "");
        setBlogTagIds(b.tags?.map((t) => t.id) ?? []);
        setPublishedAt(toDatetimeLocal(b.published_at ?? null));
        setContentLocale(b.locale ?? "fa");
        setRelatedBlogIds(b.related_blogs?.map((r) => r.id) ?? []);
        setProductIds(b.product_ids ?? []);
        setBody(b.body || "");
        setCategories(catRes.data.data ?? []);
        setTags(tagRes.data.data ?? []);
        setAuthors(authorsRes.data.data ?? []);
        setBlogsForRelated(
          (blogsRes.data.data ?? [])
            .filter((x) => x.id !== b.id)
            .filter((x) => x.published_at && Date.parse(x.published_at) <= Date.now())
            .sort((a, c) => {
              const ta = a.published_at ? Date.parse(a.published_at) : 0;
              const tc = c.published_at ? Date.parse(c.published_at) : 0;
              if (tc !== ta) return tc - ta;
              return c.id - a.id;
            })
        );

        // Map _clientId to fix focus loss
        const mappedFaqs = (faqRes.data.data ?? [])
          .map((f) => ({ ...f, _clientId: `server-${f.id}` }))
          .sort((a, b) => {
            const sa = a.sort_order ?? Number.MAX_SAFE_INTEGER;
            const sb = b.sort_order ?? Number.MAX_SAFE_INTEGER;
            return sa === sb ? a.id - b.id : sa - sb;
          });
        setFaqs(mappedFaqs);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof ApiError ? err.message : t("blog.posts.errors.loadOne"));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locale, id, t]);

  const contentHasChanges = useMemo(() => {
    if (!blog) return false;
    if (title !== blog.title) return true;
    if (contentLocale !== (blog.locale ?? "fa")) return true;
    if (slug !== blog.slug) return true;
    if (summary !== (blog.summary || "")) return true;
    if (Number(blogCategoryId) !== (blog.category?.id ?? "")) return true;
    if ((authorId === "" ? null : Number(authorId)) !== (blog.author?.id ?? null)) return true;
    const currentTagIds = [...(blog.tags?.map((t) => t.id) ?? [])].sort();
    const newTagIds = [...blogTagIds].sort();
    if (JSON.stringify(currentTagIds) !== JSON.stringify(newTagIds)) return true;
    if (publishedAt !== toDatetimeLocal(blog.published_at ?? null)) return true;
    if (JSON.stringify(productIds) !== JSON.stringify(blog.product_ids ?? [])) return true;
    const currentRelated = [...(blog.related_blogs?.map((r) => r.id) ?? [])].sort();
    if (JSON.stringify(currentRelated) !== JSON.stringify([...relatedBlogIds].sort())) return true;
    if (body !== (blog.body || "")) return true;
    return false;
  }, [blog, title, slug, summary, blogCategoryId, authorId, blogTagIds, publishedAt, relatedBlogIds, productIds, body, contentLocale]);

  const hasChanges = contentHasChanges || seoDirty;
  const leaveEditor = usePanelUnsaved(hasChanges, () => router.push(PageUrls.WebsiteDashboard.Blog));

  const handleSave = async () => {
    if (!blog) return;
    setSaving(true);
    setError(null);
    setFieldErrors({});
    try {
      const payload: Parameters<typeof blogAdminService.update>[2] = {};
      if (title !== blog.title) payload.title = title;
      if (contentLocale !== (blog.locale ?? "fa")) payload.locale = contentLocale;
      if (slug !== blog.slug) payload.slug = slug;
      if (summary !== blog.summary) payload.summary = summary;
      if (Number(blogCategoryId) !== blog.category?.id) payload.blog_category_id = blogCategoryId === "" ? undefined : Number(blogCategoryId);
      if ((authorId === "" ? null : Number(authorId)) !== (blog.author?.id ?? null)) {
        payload.author_id = authorId === "" ? null : Number(authorId);
      }

      const currentTagIds = blog.tags?.map((t) => t.id) ?? [];
      if (JSON.stringify([...blogTagIds].sort()) !== JSON.stringify([...currentTagIds].sort())) payload.blog_tag_ids = blogTagIds;

      const newPublished = fromDatetimeLocal(publishedAt);
      if (publishedAt !== toDatetimeLocal(blog.published_at ?? null)) payload.published_at = newPublished;
      if (JSON.stringify(productIds) !== JSON.stringify(blog.product_ids ?? [])) payload.product_ids = productIds;

      const currentRelated = blog.related_blogs?.map((r) => r.id) ?? [];
      if (JSON.stringify([...relatedBlogIds].sort()) !== JSON.stringify([...currentRelated].sort())) payload.related_blog_ids = relatedBlogIds;

      if (body !== (blog.body || "")) payload.body = body;

      const needContentSave = Object.keys(payload).length > 0;
      const needSeoSave = seoRef.current?.isDirty() ?? false;

      if (!needContentSave && !needSeoSave) {
        setSnack({ open: true, message: t("common.noChanges"), severity: "info" });
        setSaving(false);
        return;
      }

      if (needContentSave) {
        const res = await blogAdminService.update(locale, id, payload);
        setBlog(res.data);
        setSlug(res.data.slug);
        setBody(res.data.body ?? "");
      }

      if (needSeoSave) {
        const seoOk = await seoRef.current?.save();
        if (!seoOk) return;
      } else if (needContentSave) {
        setSnack({ open: true, message: t("common.savedSuccessfully"), severity: "success" });
      }
    } catch (err) {
      if (err instanceof ApiError) setFieldErrors(err.errors ?? {});
      setError(err instanceof ApiError ? err.message : t("blog.posts.errors.update"));
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("common.saveFailed"), severity: "error" });
    } finally {
      setSaving(false);
    }
  };

  const handlePublishNow = async () => {
    if (!blog) return;
    const now = new Date().toISOString();
    setPublishToggling(true);
    try {
      const { data } = await blogAdminService.update(locale, id, { published_at: now, locale: contentLocale });
      setPublishedAt(toDatetimeLocal(now));
      setBlog(data);
      setSnack({ open: true, message: t("blog.posts.published"), severity: "success" });
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("blog.posts.errors.publish"), severity: "error" });
    } finally {
      setPublishToggling(false);
    }
  };

  const handleUnpublish = async () => {
    if (!blog) return;
    setPublishToggling(true);
    try {
      await blogAdminService.update(locale, id, { published_at: null });
      setPublishedAt("");
      setBlog((prev) => (prev ? { ...prev, published_at: null } : null));
      setSnack({ open: true, message: t("blog.posts.movedToDrafts"), severity: "success" });
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("blog.posts.errors.unpublish"), severity: "error" });
    } finally {
      setPublishToggling(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !blog) return;
    if (!file.type.startsWith("image/")) {
      setSnack({ open: true, message: t("blog.posts.image.selectFile"), severity: "error" });
      return;
    }
    setPhotoUploading(true);
    e.target.value = "";
    try {
      const res = await blogAdminService.uploadPhoto(locale, id, file);
      setBlog((prev) => (prev ? { ...prev, photo: res.data.photo } : null));
      setSnack({ open: true, message: t("blog.posts.image.uploaded"), severity: "success" });
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("blog.posts.image.uploadFailed"), severity: "error" });
    } finally {
      setPhotoUploading(false);
    }
  };

  const handlePhotoRemove = async () => {
    if (!blog?.photo) return;
    setPhotoDeleting(true);
    try {
      await blogAdminService.deletePhoto(locale, id);
      setBlog((prev) => (prev ? { ...prev, photo: null } : null));
      setSnack({ open: true, message: t("blog.posts.image.removed"), severity: "success" });
    } catch (err) {
      setSnack({ open: true, message: err instanceof ApiError ? err.message : t("blog.posts.image.removeFailed"), severity: "error" });
    } finally {
      setPhotoDeleting(false);
    }
  };

  const handleDelete = async () => {
    if (!blog) return;
    setDeleting(true);
    setRedirectError("");
    try {
      await blogAdminService.delete(locale, id, redirectTo.trim() ? { redirect_to: redirectTo.trim(), redirect_code: redirectCode } : undefined);
      window.sessionStorage.setItem("gerdalo-blog-deleted", "true");
      router.push(PageUrls.WebsiteDashboard.Blog)
    } catch (err) {
      setRedirectError(err instanceof ApiError ? err.errors?.redirect_to?.[0] ?? err.message : t("common.deleteFailed"));
    } finally {
      setDeleting(false);
    }
  };

  const handleAddFaq = () => {
    const tempId = -Date.now();
    setFaqs((prev) => [
      ...prev,
      {
        id: tempId,
        _clientId: `new-${tempId}`,
        type: "blog",
        entity_id: id,
        title: "",
        body: "",
        is_active: true,
        sort_order: prev.length === 0 ? 1 : (prev[prev.length - 1].sort_order ?? prev.length) + 1,
      },
    ]);
  };

  const publishStatus = getPublishStatus(publishedAt ? fromDatetimeLocal(publishedAt) : null);
  const statusCfg = statusConfig[publishStatus];
  const bodyWordCount = body
    ? body
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean).length
    : 0;

  // ─── Loading Skeleton ──────────────────────────────────────────────────────
  if (loading) {
    return (
      <Box sx={{ display: "flex", flexDirection: { xs: "column", lg: "row" }, gap: 3, alignItems: "flex-start" }}>
        <Box sx={{ flex: 1, minWidth: 0, width: "100%" }}>
          <Box sx={{ ...cardStyle, p: 4, mb: 3 }}>
            <Skeleton width="60%" height={50} sx={{ mb: 2 }} />
            <Skeleton width="35%" height={24} sx={{ mb: 4 }} />
            <Skeleton variant="rounded" height={400} />
          </Box>
        </Box>
        <Box sx={{ width: { lg: 320 }, flexShrink: 0 }}>
          <Box sx={{ ...cardStyle }}>
            {[120, 160, 100, 140].map((h, i) => (
              <Box key={i} sx={{ p: 3, borderBottom: i < 3 ? "1px solid" : "none", borderColor: "divider" }}>
                <Skeleton width="40%" height={20} sx={{ mb: 2 }} />
                <Skeleton variant="rounded" height={h - 40} />
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    );
  }

  if (error && !blog) {
    return (
      <Alert severity="error" sx={{ borderRadius: 2 }} onClose={() => setError(null)}>
        {error}
      </Alert>
    );
  }

  if (!blog) return null;

  return (
    <Box sx={{ maxWidth: 1400, mx: "auto", pb: 6 }}>
      {/* ─── Header & Actions ─────────────────────────────────────────────── */}
      <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, mb: 4, flexWrap: "wrap" }}>
        <Box sx={{ display: "flex", alignItems: "center", gap: 2, minWidth: 0, flex: 1 }}>
          <Button
            onClick={leaveEditor}
            startIcon={<ArrowBackIcon fontSize="small" />}
            sx={{
              color: "text.secondary",
              textTransform: "none",
              fontWeight: 600,
              borderRadius: 2,
              "&:hover": { bgcolor: "action.hover", color: "text.primary" },
            }}>
            {t("blog.posts.title")}
          </Button>
          <Typography sx={{ color: "grey.300", fontSize: "1.2rem", fontWeight: 300 }}>/</Typography>
          <Typography
            variant="subtitle1"
            sx={{ fontWeight: 600, color: "text.primary", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {blog.title || t("blog.posts.untitled")}
          </Typography>
        </Box>

        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, flexShrink: 0 }}>
          <Box
            sx={{
              px: 2,
              py: 0.75,
              borderRadius: 5,
              bgcolor: statusCfg.bg,
              border: "1px solid",
              borderColor: statusCfg.border,
              display: "inline-flex",
              alignItems: "center",
              gap: 1,
            }}>
            <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: statusCfg.color }} />
            <Typography sx={{ fontSize: "0.75rem", fontWeight: 700, color: statusCfg.color, letterSpacing: "0.02em" }}>{t(statusCfg.label)}</Typography>
          </Box>
          <IconButton
            component={Link}
            href={PageUrls.Website.BlogPost(blog.slug)}
            locale={blog.locale ?? "fa"}
            target="_blank"
            rel={interfaceText("linkRelation")}
            aria-label={t("blog.posts.preview")}
            sx={{
              color: "text.secondary",
              border: "1px solid",
              borderColor: "grey.200",
              borderRadius: 2,
              "&:hover": { color: "primary.main", bgcolor: "action.hover", borderColor: "primary.main" },
            }}>
            <OpenInNewIcon fontSize="small" />
          </IconButton>
          <Button
            variant="contained"
            disabled={saving || !hasChanges}
            startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon fontSize="small" />}
            onClick={handleSave}
            disableElevation
            sx={{ textTransform: "none", fontWeight: 600, borderRadius: 2, px: 3, py: 1 }}>
            {saving ? t("common.saving") : t("common.saveChanges")}
          </Button>
          <Button
            variant="contained"
            color="error"
            startIcon={<DeleteOutlineIcon sx={{ fontSize: "1rem !important" }} />}
            onClick={() => { setDeleteDialogOpen(true); }}
            disabled={deleting}
            sx={{ textTransform: "none", fontWeight: 600, fontSize: "0.8125rem", px: 2, py: 0.75, borderRadius: 1.5 }}>
            {deleting ? t("common.deleting") : t("common.delete")}
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3, borderRadius: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* ─── Tabs Navigation ──────────────────────────────────────────────── */}
      <Box sx={{ borderBottom: 1, borderColor: "grey.200", mb: 3 }}>
        <Tabs
          value={mainTab}
          onChange={(_, v) => setMainTab(v)}
          sx={{ minHeight: 48, "& .MuiTab-root": { textTransform: "none", fontWeight: 600, fontSize: "0.95rem", minWidth: 100 } }}>
          <Tab label={t("common.content")} value="content" />
          <Tab label={t("common.faq")} value="faq" />
          <Tab label={t("common.seo")} value="seo" />
        </Tabs>
      </Box>

      {/* ─── Editor Layout ─────────────────────────────────────────────────── */}
      <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 3, alignItems: "flex-start" }}>
        {/* ─── Main Content Column ─────────────────────────────────────────── */}
        <Box sx={{ flex: 1, width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 3, flexGrow: 1 }}>
          <Box sx={{ ...cardStyle, p: { xs: 3, sm: 4 }, display: mainTab === "seo" ? "block" : "none" }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 3, color: "text.primary" }}>
              {t("seo.fullTitle")}
            </Typography>
            <BlogSEOOverridePanel
              ref={seoRef}
              blogId={id}
              locale={locale}
              onSnack={(msg, severity) => setSnack({ open: true, message: msg, severity })}
              pageTitle={title}
              pageContent={body}
              onDirtyChange={setSeoDirty}
              hideActions
            />
          </Box>
          {mainTab === "faq" ? (
            <Box sx={{ ...cardStyle, p: { xs: 3, sm: 4 } }}>
              <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 3 }}>
                <Typography variant="h6" sx={{ fontWeight: 700, color: "text.primary" }}>
                  {t("blog.faq.title")}
                </Typography>
                <Button
                  size="small"
                  variant="contained"
                  onClick={handleAddFaq}
                  disableElevation
                  sx={{ textTransform: "none", fontWeight: 600, borderRadius: 2 }}>
                  {t("blog.faq.add")}
                </Button>
              </Box>

              {faqLoading ? (
                <Box sx={{ display: "flex", justifyContent: "center", py: 5 }}>
                  <CircularProgress size={30} />
                </Box>
              ) : faqs.length === 0 ? (
                <Box sx={{ py: 6, px: 2, borderRadius: 3, border: "2px dashed", borderColor: "grey.200", textAlign: "center", bgcolor: "grey.50" }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600, color: "text.secondary", mb: 1 }}>
                    {t("blog.faq.empty")}
                  </Typography>
                  <Typography variant="body2" sx={{ color: "text.disabled", mb: 3 }}>
                    {t("blog.faq.emptyDescription")}
                  </Typography>
                  <Button variant="outlined" onClick={handleAddFaq} sx={{ borderRadius: 2, textTransform: "none" }}>
                    {t("blog.faq.createFirst")}
                  </Button>
                </Box>
              ) : (
                <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  {faqs.map((f) => (
                    <FaqItem
                      key={f._clientId} // Stable key prevents focus loss!
                      initialFaq={f}
                      locale={locale}
                      blogId={id}
                      onSnack={(msg, severity) => setSnack({ open: true, message: msg, severity })}
                      onSaved={(updated) => setFaqs((prev) => prev
                        .map((x) => x._clientId === f._clientId ? updated : x)
                        .sort((a, b) => (a.sort_order ?? Infinity) - (b.sort_order ?? Infinity) || a.id - b.id))}
                      onDeleteRequest={(faq) => {
                        if (faq.id < 0) {
                          setFaqs((prev) => prev.filter((x) => x._clientId !== faq._clientId));
                        } else {
                          setFaqToDelete(faq);
                        }
                      }}
                    />
                  ))}
                </Box>
              )}
            </Box>
          ) : null}
          {mainTab === "content" ? (
            <>
              {/* Basic Meta Details */}
              <Box sx={{ ...cardStyle, p: { xs: 3, sm: 4 } }}>
                <Box
                  component="input"
                  value={title}
                  aria-label={t("blog.posts.catchyTitlePlaceholder")}
                  aria-invalid={!!fieldErrors.title?.length}
                  aria-describedby={fieldErrors.title?.length ? "blog-title-error" : undefined}
                  onChange={(e: React.ChangeEvent<HTMLInputElement>) => setTitle(e.target.value)}
                  placeholder={t("blog.posts.catchyTitlePlaceholder")}
                  maxLength={60}
                  sx={{
                    width: "100%",
                    border: "none",
                    outline: "none",
                    background: "transparent",
                    fontSize: { xs: "1.75rem", sm: "2.25rem" },
                    fontWeight: 800,
                    color: "text.primary",
                    letterSpacing: "-0.02em",
                    lineHeight: 1.2,
                    mb: 1,
                    p: 0,
                    fontFamily: "inherit",
                    "&::placeholder": { color: "grey.300" },
                  }}
                />
                {fieldErrors.title?.length ? <Typography id="blog-title-error" color="error" variant="body2">{fieldErrors.title[0]}</Typography> : null}
                <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2, alignItems: "center", mb: 3 }}>
                <Box
                  className="wd-slug"
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 1,
                    flex: 1,
                    minWidth: 250,
                    bgcolor: (theme) => (theme.palette.mode === "dark" ? "background.default" : "grey.50"),
                    px: 2,
                    py: 1,
                    borderRadius: 2,
                    border: "1px solid",
                    borderColor: "divider",
                  }}>
                    <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600 }}>

                     {interfaceText("blogPath")}
                    </Typography>
                    <Box
                      component="input"
                      className="wd-slug-input"
                      value={slug}
                      aria-label={t("blog.posts.slugPlaceholder")}
                      aria-invalid={!!fieldErrors.slug?.length}
                      aria-describedby={fieldErrors.slug?.length ? "blog-slug-error" : undefined}
                      onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSlug(e.target.value)}
                      placeholder={t("blog.posts.slugPlaceholder")}
                      sx={{
                        flex: 1,
                        border: "none",
                        outline: "none",
                        background: "transparent",
                        fontSize: "0.875rem",
                        color: "text.primary",
                        fontFamily: "monospace",
                        width: "100%",
                        "&::placeholder": { color: "text.disabled" },
                      }}
                    />
                  </Box>
                  <Typography variant="caption" sx={{ color: title.length > 50 ? "warning.main" : "text.disabled", fontWeight: 500 }}>
                    {t("common.characterShortCount", { count: title.length, max: 60 })}
                  </Typography>
                </Box>
                {fieldErrors.slug?.length ? <Typography id="blog-slug-error" color="error" variant="body2">{fieldErrors.slug[0]}</Typography> : null}
                <Divider sx={{ my: 3, borderColor: "grey.100" }} />
                <TextField
                  placeholder={t("blog.posts.summaryPlaceholder")}
                  value={summary}
                  error={!!fieldErrors.summary?.length}
                  onChange={(e) => setSummary(e.target.value)}
                  multiline
                  rows={3}
                  fullWidth
                  variant="outlined"
                  label={t("blog.posts.summary")}
                  inputProps={{ maxLength: 156 }}
                  helperText={fieldErrors.summary?.[0] ?? t("blog.posts.summaryCount", { count: summary.length, max: 156 })}
                  sx={{
                    "& .MuiOutlinedInput-root": {
                      borderRadius: 2,
                      fontSize: "0.95rem",
                      bgcolor: "grey.50",
                      "& fieldset": { borderColor: "grey.200" },
                      "&:hover fieldset": { borderColor: "primary.300" },
                    },
                  }}
                />
              </Box>

              {/* Rich Text Editor Container */}
              <Box sx={{ ...cardStyle }}>
                <Box
                  className="wd-editor-header"
                  sx={{
                    px: 3,
                    py: 2,
                    borderBottom: "1px solid",
                    borderColor: "divider",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    bgcolor: (theme) => (theme.palette.mode === "dark" ? "background.default" : "grey.50"),
                  }}>
                  <Typography variant="subtitle2" sx={{ fontWeight: 600, color: "text.primary" }}>
                    {t("blog.posts.body")}
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 500 }}>
                    {t("blog.posts.readingStats", { words: bodyWordCount, minutes: Math.max(1, Math.ceil(bodyWordCount / 200)) })}
                  </Typography>
                </Box>
                <Box sx={{ p: 0, minHeight: 500 }}>
                  <Box dir={contentLocale === "fa" ? "rtl" : "ltr"}>
                    <BlogRichTextEditor key={id} value={body} onChange={setBody} placeholder={t("blog.posts.bodyPlaceholder")} minHeight={500} />
                  </Box>
                </Box>
              </Box>
            </>
          ) : null}
        </Box>

        {/* ─── Sidebar Column ─────────────────────────────────────────────── */}
        <Box
          sx={{ width: { lg: 320 }, flexShrink: 0, position: { lg: "sticky" }, top: { lg: 24 }, display: "flex", flexDirection: "column", gap: 3 }}>
          <Box sx={{ ...cardStyle }}>
            {/* Publishing Control */}
            <SidebarSection title={t("blog.posts.publishing")}>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                <TextField select label={t("blog.posts.contentLocale")} value={contentLocale}
                  onChange={event => setContentLocale(event.target.value === "en" ? "en" : "fa")}>
                  <MenuItem value="fa">{t("blog.posts.persian")}</MenuItem>
                  <MenuItem value="en">{t("blog.posts.english")}</MenuItem>
                </TextField>
                <JalaliDateTimePicker
                  label={t("blog.posts.publishDate")}
                  value={publishedAt}
                  disabled={!canPublish}
                  onChange={setPublishedAt}
                  helperText={t("blog.posts.publishDateHelp")}
                  sx={{ "& .MuiOutlinedInput-root": { borderRadius: 2, fontSize: "0.875rem", bgcolor: "grey.50" } }}
                />
                <Box sx={{ display: "flex", gap: 1.5 }}>
                  {(publishStatus === "draft" || publishStatus === "scheduled") && (
                    <Button
                      variant="contained"
                      color="primary"
                      disabled={publishToggling || !canPublish}
                      onClick={handlePublishNow}
                      disableElevation
                      fullWidth
                      startIcon={publishToggling ? <CircularProgress size={14} color="inherit" /> : undefined}
                      sx={{ textTransform: "none", borderRadius: 2, fontWeight: 600 }}>
                      {t("blog.posts.publishNow")}
                    </Button>
                  )}
                  {(publishStatus === "published" || publishStatus === "scheduled") && (
                    <Button
                      variant="outlined"
                      color="inherit"
                      disabled={publishToggling || !canPublish}
                      onClick={handleUnpublish}
                      fullWidth
                      startIcon={publishToggling ? <CircularProgress size={14} /> : undefined}
                      sx={{ textTransform: "none", borderRadius: 2, fontWeight: 600, color: "text.secondary", borderColor: "grey.300" }}>
                      {t("blog.posts.revertToDraft")}
                    </Button>
                  )}
                </Box>
              </Box>
            </SidebarSection>

            {/* Featured Image */}
            <SidebarSection title={t("blog.posts.image.featured")}>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: "none" }} aria-hidden />
              {blog.photo ? (
                <Box>
                  <Box
                    component="img"
                    src={blog.photo.url}
                    alt={t("blog.posts.image.featuredAlt")}
                    sx={{
                      width: "100%",
                      minWidth: 0,
                      maxWidth: "100%",
                      aspectRatio: "16 / 9",
                      height: "auto",
                      objectFit: "cover",
                      objectPosition: "center",
                      borderRadius: 2,
                      border: "1px solid",
                      borderColor: "grey.200",
                      mb: 1.5,
                      display: "block",
                    }}
                  />
                  <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mb: 1.5, fontSize: "0.75rem", lineHeight: 1.4 }}>
                    {blog.photo.width}×{blog.photo.height} • {(blog.photo.size_kb || 0).toFixed(1)} {interfaceText("kilobytes")}
                  </Typography>
                  <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1 }}>
                    <Button
                      size="small"
                      variant="outlined"
                      color="inherit"
                      startIcon={photoUploading ? <CircularProgress size={14} /> : <AddPhotoAlternateIcon fontSize="small" />}
                      disabled={photoUploading}
                      onClick={() => fileInputRef.current?.click()}
                      sx={{
                        borderRadius: 2,
                        textTransform: "none",
                        fontWeight: 600,
                        borderColor: "grey.300",
                        color: "text.primary",
                        minWidth: 0,
                        px: 1.5,
                        gap: 0.75,
                        "& .MuiButton-startIcon": { m: 0, mx: 0, marginInline: 0 },
                      }}>
                      {t("common.replace")}
                    </Button>
                    <Button
                      size="small"
                      color="error"
                      variant="text"
                      startIcon={photoDeleting ? <CircularProgress size={14} /> : <DeleteOutlineIcon fontSize="small" />}
                      disabled={photoDeleting}
                      onClick={handlePhotoRemove}
                      sx={{
                        borderRadius: 2,
                        textTransform: "none",
                        fontWeight: 600,
                        minWidth: 0,
                        px: 1,
                        gap: 0.75,
                        "& .MuiButton-startIcon": { m: 0, mx: 0, marginInline: 0 },
                      }}>
                      {t("common.remove")}
                    </Button>
                  </Box>
                </Box>
              ) : (
                <Box
                  onClick={() => !photoUploading && fileInputRef.current?.click()}
                  sx={{
                    border: "2px dashed",
                    borderColor: "grey.300",
                    borderRadius: 2.5,
                    py: 4,
                    px: 2,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: 1.5,
                    cursor: "pointer",
                    transition: "all 0.2s",
                    bgcolor: (theme) => (theme.palette.mode === "dark" ? "background.default" : "grey.50"),
                    "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
                  }}>
                  {photoUploading ? <CircularProgress size={28} /> : <AddPhotoAlternateIcon sx={{ color: "grey.400", fontSize: "2.5rem" }} />}
                  <Typography variant="subtitle2" sx={{ color: "text.primary", fontWeight: 600 }}>
                    {photoUploading ? t("common.uploading") : t("blog.posts.image.clickUpload")}
                  </Typography>
                  {!photoUploading && (
                    <Typography variant="caption" sx={{ color: "text.secondary", textAlign: "center", lineHeight: 1.4 }}>
                      {t("blog.posts.image.dimensions")}
                      <br />
                      {t("blog.posts.image.maxSize")}
                    </Typography>
                  )}
                </Box>
              )}
            </SidebarSection>

            {/* Categorization */}
            <SidebarSection title={t("blog.posts.categorization")}>
              <Box sx={{ display: "flex", flexDirection: "column", gap: 2.5 }}>
                <FormControl fullWidth size="small">
                  <InputLabel id="cat-label">{t("common.category")}</InputLabel>
                  <Select
                    labelId="cat-label"
                    label={t("common.category")}
                    value={blogCategoryId}
                    onChange={(e) => setBlogCategoryId(String(e.target.value) === "" ? "" : Number(e.target.value))}
                    sx={{ borderRadius: 2, bgcolor: "grey.50" }}>
                    {categories.length === 0 ? (
                      <MenuItem disabled>{t("blog.categories.noneAvailable")}</MenuItem>
                    ) : (
                      categories.map((c) => (
                        <MenuItem key={c.id} value={c.id}>
                          {c.name}
                        </MenuItem>
                      ))
                    )}
                  </Select>
                </FormControl>

                <FormControl fullWidth size="small">
                  <InputLabel id="author-label">{t("common.author")}</InputLabel>
                  <Select
                    labelId="author-label"
                    label={t("common.author")}
                    value={authorId}
                    onChange={(e) => setAuthorId(String(e.target.value) === "" ? "" : Number(e.target.value))}
                    sx={{ borderRadius: 2, bgcolor: "grey.50" }}>
                    <MenuItem value="">—</MenuItem>
                    {authors.map((a) => (
                      <MenuItem key={a.id} value={a.id}>
                        {a.name}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>

                <FormControl fullWidth size="small">
                  <InputLabel id="tag-label">{t("common.tags")}</InputLabel>
                  <Select
                    labelId="tag-label"
                    label={t("common.tags")}
                    multiple
                    value={blogTagIds}
                    onChange={(e) => setBlogTagIds(Array.isArray(e.target.value) ? e.target.value.map(Number) : [])}
                    input={<OutlinedInput label={t("common.tags")} sx={{ borderRadius: 2, bgcolor: "grey.50" }} />}
                    renderValue={(selected) => (
                      <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                        {(selected as number[]).map((id) => {
                          const tag = tags.find((t) => t.id === id);
                          return tag ? <Chip key={id} label={tag.name} size="small" sx={{ borderRadius: 1.5, fontWeight: 500 }} /> : null;
                        })}
                      </Box>
                    )}>
                    {tags.length === 0 ? (
                      <MenuItem disabled>{t("blog.tags.noneAvailable")}</MenuItem>
                    ) : (
                      tags.map((t) => (
                        <MenuItem key={t.id} value={t.id}>
                          {t.name}
                        </MenuItem>
                      ))
                    )}
                  </Select>
                </FormControl>
              </Box>
            </SidebarSection>

            {/* Related Posts */}
            <SidebarSection title={t("blog.posts.relatedArticles")} defaultOpen={false}>
              <FormControl fullWidth size="small">
                <InputLabel id="related-label">{t("blog.posts.selectPosts")}</InputLabel>
                <Select
                  labelId="related-label"
                  label={t("blog.posts.selectPosts")}
                  multiple
                  value={relatedBlogIds}
                  onChange={(e) => setRelatedBlogIds(Array.isArray(e.target.value) ? e.target.value.map(Number) : [])}
                  input={<OutlinedInput label={t("blog.posts.selectPosts")} sx={{ borderRadius: 2, bgcolor: "grey.50" }} />}
                  renderValue={(selected) => t("common.selectedCount", { count: (selected as number[]).length })}>
                  {blogsForRelated.length === 0 ? (
                    <MenuItem disabled>{t("blog.posts.noneAvailable")}</MenuItem>
                  ) : (
                    blogsForRelated.map((b) => (
                      <MenuItem key={b.id} value={b.id}>
                        <Typography variant="body2" noWrap sx={{ maxWidth: 220 }}>
                          {b.title}
                        </Typography>
                      </MenuItem>
                    ))
                  )}
                </Select>
              </FormControl>
            </SidebarSection>
            <SidebarSection title={t("blog.posts.featuredProducts")} defaultOpen={false}>
              <BlogProductPicker locale={locale} ids={productIds} onChange={setProductIds} />
            </SidebarSection>
          </Box>

          {/* Unsaved Changes Banner */}
          {hasChanges && (
            <Box
              sx={{
                p: 2,
                bgcolor: "warning.50",
                borderRadius: 3,
                border: "1px solid",
                borderColor: "warning.200",
                display: "flex",
                gap: 1.5,
                alignItems: "center",
              }}>
              <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: "warning.main", flexShrink: 0 }} />
              <Typography variant="body2" sx={{ color: "warning.800", fontWeight: 600 }}>
                {t("common.unsavedChangesReminder")}
              </Typography>
            </Box>
          )}
        </Box>
      </Box>

      {/* ─── Delete Dialog ──────────────────────────────────────────────────── */}
      <DeleteConfirmDialog
        open={!!faqToDelete}
        onClose={() => setFaqToDelete(null)}
        title={t("blog.faq.deleteTitle")}
        message={t("blog.faq.deleteMessage")}
        itemName={faqToDelete?.title}
        isLoading={!!faqDeletingId}
        onConfirm={async () => {
          if (!faqToDelete) return;
          setFaqDeletingId(faqToDelete.id);
          try {
            await blogFaqService.deleteAdmin(locale, faqToDelete.id);
            setFaqs((prev) => prev.filter((x) => x.id !== faqToDelete.id));
            setSnack({ open: true, message: t("blog.faq.deleted"), severity: "success" });
            setFaqToDelete(null);
          } catch (err) {
            setSnack({ open: true, message: err instanceof ApiError ? err.message : t("blog.faq.errors.delete"), severity: "error" });
          } finally {
            setFaqDeletingId(null);
          }
        }}
      />

      {/* ─── Notifications ──────────────────────────────────────────────────── */}
      <Snackbar
        open={snack.open}
        autoHideDuration={4000}
        onClose={() => setSnack((p) => ({ ...p, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}>
        <Alert
          onClose={() => setSnack((p) => ({ ...p, open: false }))}
          severity={snack.severity}
          sx={{ borderRadius: 2, fontWeight: 500, boxShadow: "0px 4px 12px rgba(0,0,0,0.1)" }}>
          {snack.message}
        </Alert>
      </Snackbar>
      <DeleteConfirmDialog
        open={deleteDialogOpen}
        onClose={() => {
          if (!deleting) setDeleteDialogOpen(false);
        }}
        onConfirm={handleDelete}
        title={t("blog.posts.deleteTitle", { title })}
        message={t("blog.posts.deleteMessage", { title })}
        isLoading={deleting}
      >
        <TextField fullWidth size="small" label={t("blog.posts.redirectDestination")} value={redirectTo}
          disabled={deleting} placeholder={interfaceText("blogPath")} slotProps={{ htmlInput: { dir: "ltr" } }}
          error={!!redirectError} helperText={redirectError}
          onChange={event => setRedirectTo(event.target.value)} />
        <TextField select fullWidth size="small" sx={{ mt: 2 }} label={t("blog.posts.redirectStatus")}
          disabled={deleting || !redirectTo.trim()} value={redirectCode}
          onChange={event => setRedirectCode(Number(event.target.value) === 307 ? 307 : 308)}>
          <MenuItem value={307}>{t("blog.posts.redirectTemporary")}</MenuItem>
          <MenuItem value={308}>{t("blog.posts.redirectPermanent")}</MenuItem>
        </TextField>
      </DeleteConfirmDialog>
    </Box>

  );
}
