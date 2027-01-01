"use client";

import React, { useState, useEffect } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import FormControlLabel from "@mui/material/FormControlLabel";
import Switch from "@mui/material/Switch";
import CircularProgress from "@mui/material/CircularProgress";
import Skeleton from "@mui/material/Skeleton";
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import Snackbar from "@mui/material/Snackbar";
import { Link } from "@/i18n/routing";
import { useRouter } from "@/lib/router";
import { PageUrls } from "@/lib/pages";
import { useLocale, useTranslations } from "next-intl";
import { contactService } from "@/services/contactService";
import { ApiError } from "@/lib/api-client";
import type { Contact } from "@/types/contact";
import { formatBlogDate } from "@/lib/blog-utils";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import SaveIcon from "@mui/icons-material/Save";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";

interface WebsiteContactDetailProps {
  id: number;
}

function contactStatus(contact: Contact): "unread" | "read" | "replied" {
  if (contact.replied_at) return "replied";
  if (contact.read_at) return "read";
  return "unread";
}

function StatusChip({ status }: { status: "unread" | "read" | "replied" }) {
  const t = useTranslations("common.dashboard");
  const config = {
    unread: { label: t("contactForms.status.unread"), bg: "rgba(239, 68, 68, 0.1)", color: "#dc2626" },
    read: { label: t("contactForms.status.read"), bg: "rgba(107, 114, 128, 0.1)", color: "#6b7280" },
    replied: { label: t("contactForms.status.replied"), bg: "rgba(5, 150, 105, 0.1)", color: "#059669" },
  }[status];
  return (
    <Box sx={{ display: "inline-flex", alignItems: "center", px: 1.25, py: 0.35, borderRadius: 5, bgcolor: config.bg }}>
      <Typography sx={{ fontSize: "0.7rem", fontWeight: 700, color: config.color, letterSpacing: "0.03em" }}>
        {config.label}
      </Typography>
    </Box>
  );
}

export default function WebsiteContactDetail({ id }: WebsiteContactDetailProps) {
  const panelText = useTranslations("panel.websiteContactDetail");
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const router = useRouter();
  const [contact, setContact] = useState<Contact | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ open: boolean; message: string; severity: "success" | "error" | "info" | "warning" }>({
    open: false,
    message: "",
    severity: "success",
  });
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);

  const showToast = (message: string, severity: "success" | "error" | "info" | "warning") => {
    setToast({ open: true, message, severity });
  };

  // Editable state
  const [readAt, setReadAt] = useState(false);
  const [topic, setTopic] = useState("other");
  const [channel, setChannel] = useState("");
  const [repliedAt, setRepliedAt] = useState(false);
  const [adminNotes, setAdminNotes] = useState("");

  const loadContact = async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await contactService.get(locale, id);
      const c = res.data;
      setContact(c);
      setReadAt(!!c.read_at);
      setRepliedAt(!!c.replied_at);
      setAdminNotes(c.admin_notes ?? "");
      setTopic(c.topic ?? "other");
      setChannel(c.reply_channel ?? "");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("contactForms.errors.loadOne"));
      setContact(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadContact();
  }, [locale, id]);

  const handleSave = async () => {
    if (!contact) return;
    try {
      setSaving(true);
      setError(null);
      const res = await contactService.update(locale, id, {
        read_at: readAt,
        replied_at: repliedAt,
        admin_notes: adminNotes || null,
        topic, reply_channel: channel || null,
      });
      setContact(res.data);
      showToast(t("contactForms.updated"), "success");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("contactForms.errors.update"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    try {
      setDeleting(true);
      setError(null);
      await contactService.delete(locale, id);
      setDeleteDialogOpen(false);
      router.push(PageUrls.WebsiteDashboard.ContactForms);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("contactForms.errors.delete"));
      setDeleteDialogOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <Box className="wd-card" sx={{ p: 3 }}>
        <Skeleton width="40%" height={32} sx={{ mb: 2 }} />
        <Skeleton width="60%" height={24} sx={{ mb: 1 }} />
        <Skeleton width="50%" height={24} />
      </Box>
    );
  }

  if (!contact) {
    return (
      <Box className="wd-card" sx={{ p: 3 }}>
        <Alert severity="error" sx={{ mb: 2 }}>
          {error || t("contactForms.notFound")}
        </Alert>
        <Button component={Link} href={PageUrls.WebsiteDashboard.ContactForms} startIcon={<ArrowBackIcon />}>
          {t("contactForms.backToList")}
        </Button>
      </Box>
    );
  }

  return (
    <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
        <Button
          component={Link}
          href={PageUrls.WebsiteDashboard.ContactForms}
          startIcon={<ArrowBackIcon />}
          size="small"
          sx={{ color: "text.secondary" }}
        >
          {t("common.back")}
        </Button>
      </Box>

      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ borderRadius: 1.5 }}>
          {error}
        </Alert>
      )}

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
        <Box sx={{ px: 2.5, py: 2, borderBottom: "1px solid", borderColor: "divider", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1 }}>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1.5 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, fontSize: "1.125rem" }}>
              {contact.name}
            </Typography>
            <StatusChip status={contactStatus(contact)} />
          </Box>
          <Typography variant="body2" sx={{ color: "text.disabled", fontSize: "0.8125rem" }}>
            {formatBlogDate(contact.created_at, locale)}
          </Typography>
        </Box>

        <Box sx={{ px: 2.5, py: 2 }}>
          <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "text.secondary", fontSize: "0.7rem" }}>
            {t("common.details")}
          </Typography>
          <Box sx={{ mt: 1.5, display: "flex", flexDirection: "column", gap: 1 }}>
            <Box>
              <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>{t("common.email")}</Typography>
              <Typography sx={{ fontSize: "0.9375rem" }}>{contact.email || "—"}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>{t("common.company")}</Typography>
              <Typography sx={{ fontSize: "0.9375rem" }}>{contact.company_name || "—"}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>{t("common.phone")}</Typography>
              <Typography sx={{ fontSize: "0.9375rem" }}>{contact.phone_number || "—"}</Typography>
            </Box>
            {contact.order_number && (
              <Box>
                <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>{panelText("typography")}</Typography>
                <Button href={`/grdl-pnl/orders/${contact.order_number}/`}>{contact.order_number} {panelText("button")}</Button>
              </Box>
            )}
            {contact.designer_name && (
              <Box>
                <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>{panelText("typography2")}</Typography>
                <Typography sx={{ fontSize: "0.9375rem" }}>{contact.designer_name}</Typography>
              </Box>
            )}
            {contact.ip_address && (
              <Box>
                <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>{t("common.ip")}</Typography>
                <Typography sx={{ fontSize: "0.8125rem", fontFamily: "monospace" }}>{contact.ip_address}</Typography>
              </Box>
            )}
          </Box>

          <Box sx={{ mt: 2.5 }}>
            <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.07em", color: "text.secondary", fontSize: "0.7rem" }}>
              {t("contactForms.message")}
            </Typography>
            <Box
              sx={{
                mt: 1,
                p: 2,
                borderRadius: 1.5,
                bgcolor: "grey.50",
                border: "1px solid",
                borderColor: "divider",
              }}
            >
              <Typography sx={{ fontSize: "0.9375rem", whiteSpace: "pre-wrap" }}>{contact.body || "—"}</Typography>
            </Box>
          </Box>
        </Box>
      </Box>

      <Box
        className="wd-card"
        sx={{
          bgcolor: "background.paper",
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          p: 2.5,
        }}
      >
        <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 2, fontSize: "0.875rem" }}>
          {t("contactForms.detail.updateStatusNotes")}
        </Typography>
        <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
          <TextField select label={panelText("label")} value={topic} onChange={event => setTopic(event.target.value)} slotProps={{ select: { native: true } }}>
            <option value="order">{panelText("option")}</option>
            <option value="identity">{panelText("option2")}</option>
            <option value="delete">{panelText("option3")}</option>
            <option value="inactive">{panelText("option4")}</option>
            <option value="other">{panelText("option5")}</option>
          </TextField>
          <TextField select label={panelText("label2")} value={channel} onChange={event => setChannel(event.target.value)} slotProps={{ select: { native: true } }}>
            <option value="">{panelText("option6")}</option>
            <option value="phone">{panelText("option7")}</option>
            <option value="bale">{panelText("option8")}</option>
            <option value="email">{panelText("option9")}</option>
          </TextField>
          <FormControlLabel
            control={<Switch checked={readAt} onChange={(e) => setReadAt(e.target.checked)} color="primary" />}
            label={panelText("label3")}
          />
          <FormControlLabel
            control={<Switch checked={repliedAt} onChange={(e) => setRepliedAt(e.target.checked)} color="primary" />}
            label={panelText("label4")}
          />
          <TextField
            label={t("contactForms.detail.adminNotes")}
            multiline
            rows={4}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder={panelText("placeholder")}
            fullWidth
            size="small"
            sx={{ "& .MuiOutlinedInput-root": { borderRadius: 1.5 } }}
          />
          <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={saving}
              startIcon={saving ? <CircularProgress size={18} color="inherit" /> : <SaveIcon />}
              sx={{ borderRadius: 1.5 }}
            >
              {saving ? t("common.saving") : t("common.saveChanges")}
            </Button>
            <Button
              variant="outlined"
              color="error"
              onClick={() => setDeleteDialogOpen(true)}
              disabled={deleting}
              startIcon={<DeleteOutlineIcon />}
              sx={{ borderRadius: 1.5 }}
            >
              {t("contactForms.detail.deleteContact")}
            </Button>
          </Box>
        </Box>
      </Box>

      <PanelConfirmDialog open={deleteDialogOpen} busy={deleting}
        title={t("contactForms.detail.deleteTitle")} description={t("contactForms.detail.deleteDescription")}
        cancel={t("common.cancel")} confirm={deleting ? t("common.deleting") : t("common.delete")}
        onCancel={() => setDeleteDialogOpen(false)} onConfirm={handleDelete} />

      <Snackbar
        open={toast.open}
        autoHideDuration={6000}
        onClose={() => setToast((p) => ({ ...p, open: false }))}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
      >
        <Alert
          onClose={() => setToast((p) => ({ ...p, open: false }))}
          severity={toast.severity}
          sx={{ width: "100%" }}
        >
          {toast.message}
        </Alert>
      </Snackbar>
    </Box>
  );
}
