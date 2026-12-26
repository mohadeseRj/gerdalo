"use client";

import React, { useState, useEffect } from "react";
import { useTheme } from "@mui/material";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Button from "@mui/material/Button";
import TextField from "@mui/material/TextField";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import FormControl from "@mui/material/FormControl";
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MenuItem from "@mui/material/MenuItem";
import Chip from "@mui/material/Chip";
import Switch from "@mui/material/Switch";
import FormControlLabel from "@mui/material/FormControlLabel";
import OutlinedInput from "@mui/material/OutlinedInput";
import IconButton from "@mui/material/IconButton";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import Paper from "@mui/material/Paper";
import useMediaQuery from "@mui/material/useMediaQuery";
import CloseIcon from "@mui/icons-material/Close";
import EditIcon from "@mui/icons-material/Edit";
import SaveIcon from "@mui/icons-material/Save";
import CancelIcon from "@mui/icons-material/Cancel";
import PersonIcon from "@mui/icons-material/Person";
import AdminPanelSettingsIcon from "@mui/icons-material/AdminPanelSettings";
import RichTextEditor, { richTextProseSx } from "@/components/common/RichTextEditor";
import { emailValidation, PHONE_PLACEHOLDER } from "@/utils/validation";
import { useLocale, useTranslations } from "next-intl";
import { formatBlogDateTime } from "@/lib/blog-utils";
import { JalaliDatePicker } from "@/components/common/JalaliDatePicker";

interface ViewEditModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  data: any;
  onSave: (updatedData: any) => Promise<void>;
  fields: FieldConfig[];
  isLoading?: boolean;
  readOnly?: boolean;
}

interface FieldConfig {
  key: string;
  label: string;
  type:
    | "text"
    | "password"
    | "email"
    | "tel"
    | "date"
    | "datetime"
    | "select"
    | "multiselect"
    | "textarea"
    | "richtext"
    | "readonly"
    | "switch";
  required?: boolean;
  options?: { value: string | number; label: string }[];
  section?: "basic" | "contact" | "system" | "additional";
  helperText?: string;
  placeholder?: string;
  maxLength?: number;
  editorOutlined?: boolean;
}

const FIELD_SECTIONS = {
  basic: { titleKey: "sections.general", icon: PersonIcon },
  contact: { titleKey: "sections.contact", icon: PersonIcon },
  system: { titleKey: "sections.system", icon: AdminPanelSettingsIcon },
  additional: { titleKey: "sections.additional", icon: PersonIcon },
};

const SECTION_ORDER: (keyof typeof FIELD_SECTIONS)[] = ["basic", "contact", "system", "additional"];

const ViewEditModal: React.FC<ViewEditModalProps> = ({
  open,
  onClose,
  title,
  data,
  onSave,
  fields,
  isLoading = false,
  readOnly = false,
}) => {
  const t = useTranslations("common.shared");
  const tValidation = useTranslations("common.validation");
  const locale = useLocale();
  const theme = useTheme();
  const isSmall = useMediaQuery(theme.breakpoints.down("sm"));
  const [isEditMode, setIsEditMode] = useState(false);
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data) setFormData({ ...data });
  }, [data]);

  useEffect(() => {
    if (open) {
      const hasId = data?.id != null && typeof data.id === "number";
      setIsEditMode(!hasId);
    }
  }, [open, data?.id]);

  const handleInputChange = (field: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const validate = () => {
    const next: Record<string, string> = {};
    fields.forEach((field) => {
      if (field.type === "readonly" || field.type === "datetime") return;
      const value = formData[field.key];
      if (field.required && (value === undefined || value === null || value === "")) {
        next[field.key] = t("validation.required", { field: field.label });
      }
      if (field.type === "email" && value) {
        const emailError = emailValidation(String(value), tValidation);
        if (emailError) {
          next[field.key] = emailError;
        }
      }
    });
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSave = async () => {
    if (!validate()) return;
    try {
      setSaving(true);
      await onSave(formData);
      setIsEditMode(false);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const handleCancel = () => {
    if (data) setFormData({ ...data });
    setErrors({});
    setIsEditMode(false);
    onClose();
  };

  const handleClose = () => {
    setIsEditMode(false);
    setErrors({});
    onClose();
  };

  const groupedFields = fields.reduce(
    (acc, field) => {
      const section = field.section || "basic";
      if (!acc[section]) acc[section] = [];
      acc[section].push(field);
      return acc;
    },
    {} as Record<string, FieldConfig[]>,
  );

  const formatValue = (field: FieldConfig, value: unknown) => {
    if (value === undefined || value === null || value === "") return "-";
    if (field.type === "datetime") {
      return formatBlogDateTime(String(value), locale) || "-";
    }
    if (field.type === "select") {
      const opt = field.options?.find((o) => String(o.value) === String(value));
      return opt?.label ?? String(value);
    }
    if (field.type === "multiselect" && Array.isArray(value)) {
      return value
        .map((v) => field.options?.find((o) => String(o.value) === String(v))?.label ?? String(v))
        .join(", ");
    }
    if (field.type === "switch") return value ? t("yes") : t("no");
    return String(value);
  };

  const renderReadOnlyField = (field: FieldConfig, value: unknown) => {
    if (field.type === "richtext") {
      const html = value && String(value).trim() ? String(value) : "";
      return (
        <Box key={field.key} sx={{ mb: 2 }}>
          <Typography variant="caption" sx={{ fontWeight: 500, textTransform: "uppercase", display: "block", mb: 0.5 }}>
            {field.label}
          </Typography>
          <Box
            className="rich-editor-prose"
            sx={{ ...richTextProseSx, minHeight: 24 }}
            dangerouslySetInnerHTML={{ __html: html || "<p>-</p>" }}
          />
        </Box>
      );
    }

    return (
      <Box key={field.key} sx={{ mb: 2 }}>
        <Typography variant="caption" sx={{ fontWeight: 500, textTransform: "uppercase", display: "block", mb: 0.5 }}>
          {field.label}
        </Typography>
        <Typography variant="body1">{formatValue(field, value)}</Typography>
      </Box>
    );
  };

  const renderEditField = (field: FieldConfig, value: unknown) => {
    if (field.type === "readonly" || field.type === "datetime") {
      return renderReadOnlyField(field, value);
    }

    if (field.type === "date") {
      return (
        <FormControl key={field.key} fullWidth sx={{ mb: 2 }}>
          <Typography sx={{ fontWeight: 500, fontSize: "0.875rem", mb: 1 }}>{field.label}</Typography>
          <JalaliDatePicker
            value={String(value ?? "")}
            onChange={(next) => handleInputChange(field.key, next)}
            error={!!errors[field.key]}
            helperText={errors[field.key] || field.helperText}
          />
        </FormControl>
      );
    }

    if (field.type === "switch") {
      return (
        <FormControl key={field.key} fullWidth sx={{ mb: 2 }}>
          <Typography sx={{ fontWeight: 500, fontSize: "0.875rem", mb: 1 }}>{field.label}</Typography>
          <FormControlLabel
            control={<Switch checked={Boolean(value)} onChange={(e) => handleInputChange(field.key, e.target.checked)} />}
            label={field.helperText ? <Typography variant="caption">{field.helperText}</Typography> : null}
          />
        </FormControl>
      );
    }

    if (field.type === "richtext") {
      return (
        <FormControl key={field.key} fullWidth sx={{ mb: 2 }}>
          <Typography sx={{ fontWeight: 500, fontSize: "0.875rem", mb: 1 }}>{field.label}</Typography>
          <RichTextEditor
            value={String(value || "")}
            onChange={(html) => handleInputChange(field.key, html)}
            placeholder={field.placeholder ?? t("richText.writeContent")}
            minHeight={280}
            outlined={field.editorOutlined ?? false}
          />
        </FormControl>
      );
    }

    if (field.type === "select") {
      return (
        <FormControl key={field.key} fullWidth sx={{ mb: 2 }}>
          <Typography sx={{ fontWeight: 500, fontSize: "0.875rem", mb: 1 }}>{field.label}</Typography>
          <Select
            value={value ?? ""}
            onChange={(e) => handleInputChange(field.key, e.target.value)}
            displayEmpty
            size="small">
            {(field.options ?? []).map((opt) => (
              <MenuItem key={String(opt.value)} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      );
    }

    if (field.type === "multiselect") {
      const selected = Array.isArray(value) ? value : [];
      return (
        <FormControl key={field.key} fullWidth sx={{ mb: 2 }}>
          <Typography sx={{ fontWeight: 500, fontSize: "0.875rem", mb: 1 }}>{field.label}</Typography>
          <Select
            multiple
            value={selected}
            onChange={(e) => handleInputChange(field.key, e.target.value)}
            input={<OutlinedInput size="small" />}
            renderValue={(selectedValues) => (
              <Box sx={{ display: "flex", flexWrap: "wrap", gap: 0.5 }}>
                {(selectedValues as Array<string | number>).map((val) => (
                  <Chip
                    key={String(val)}
                    label={field.options?.find((o) => String(o.value) === String(val))?.label ?? String(val)}
                    size="small"
                  />
                ))}
              </Box>
            )}
            size="small">
            {(field.options ?? []).map((opt) => (
              <MenuItem key={String(opt.value)} value={opt.value}>
                {opt.label}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      );
    }

    return (
      <FormControl key={field.key} fullWidth sx={{ mb: 2 }}>
        <Typography sx={{ fontWeight: 500, fontSize: "0.875rem", mb: 1 }}>{field.label}</Typography>
        <TextField
          type={field.type === "textarea" ? undefined : field.type}
          value={String(value ?? "")}
          onChange={(e) => handleInputChange(field.key, e.target.value)}
          variant="outlined"
          size="small"
          multiline={field.type === "textarea"}
          rows={field.type === "textarea" ? 4 : 1}
          placeholder={field.type === "tel" ? (field.placeholder ?? PHONE_PLACEHOLDER) : field.placeholder}
          error={!!errors[field.key]}
          helperText={errors[field.key] || field.helperText}
        />
      </FormControl>
    );
  };

  const renderSection = (sectionKey: keyof typeof FIELD_SECTIONS, sectionFields: FieldConfig[]) => {
    const section = FIELD_SECTIONS[sectionKey];
    const Icon = section.icon;
    return (
      <Paper key={sectionKey} elevation={0} sx={{ p: 3, border: "1px solid", borderColor: "divider", borderRadius: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", mb: 2 }}>
          <Icon sx={{ color: "primary.main", marginInlineEnd: 1, fontSize: 20 }} />
          <Typography variant="h6" sx={{ fontWeight: 600 }}>
            {t(section.titleKey)}
          </Typography>
        </Box>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2 }}>
          {sectionFields.map((field) => {
            const value = formData[field.key];
            return isEditMode && !readOnly ? renderEditField(field, value) : renderReadOnlyField(field, value);
          })}
        </Box>
      </Paper>
    );
  };

  const displayName =
    data && typeof data.first_name === "string" && typeof data.last_name === "string"
      ? `${data.first_name} ${data.last_name}`
      : typeof data?.email === "string"
        ? data.email
        : title;

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="lg" fullWidth fullScreen={isSmall}>
      <DialogTitle sx={{ borderBottom: "1px solid", borderColor: "divider", p: 3 }}>
        <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 600 }}>
              {isEditMode ? t("viewEdit.editTitle", { title }) : displayName}
            </Typography>
            <Typography variant="body2" color="text.secondary">
              {isEditMode ? t("viewEdit.editingDescription", { title }) : t("viewEdit.viewDescription", { title })}
            </Typography>
          </Box>
          <Box sx={{ display: "flex", alignItems: "center", gap: 1 }}>
            {!isEditMode && !isLoading && !readOnly && (
              <Button onClick={() => setIsEditMode(true)} startIcon={<EditIcon />} variant="outlined" size="small">
                {t("actions.edit")}
              </Button>
            )}
            <IconButton onClick={handleClose}>
              <CloseIcon />
            </IconButton>
          </Box>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ p: 3, bgcolor: "grey.50" }}>
        {isLoading ? (
          <Box sx={{ display: "flex", justifyContent: "center", p: 6 }}>
            <CircularProgress />
          </Box>
        ) : (
          <Stack spacing={2}>
            {SECTION_ORDER.map((sectionKey) => {
              const sectionFields = groupedFields[sectionKey];
              if (!sectionFields?.length) return null;
              return renderSection(sectionKey, sectionFields);
            })}
          </Stack>
        )}
      </DialogContent>

      <DialogActions sx={{ p: 3, borderTop: "1px solid", borderColor: "divider", gap: 1 }}>
        {readOnly || !isEditMode ? (
          <Button onClick={handleClose} variant="outlined">
            {t("actions.close")}
          </Button>
        ) : (
          <>
            <Button onClick={handleCancel} startIcon={<CancelIcon />} variant="outlined" disabled={saving}>
              {t("actions.cancel")}
            </Button>
            <Button
              onClick={handleSave}
              variant="contained"
              startIcon={saving ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
              disabled={saving}>
              {saving ? t("actions.saving") : t("actions.saveChanges")}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
};

export default ViewEditModal;
