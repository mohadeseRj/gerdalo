"use client";

import React, { useState, useEffect, useRef } from "react";
import { useTheme } from '@mui/material';
import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import Typography from '@mui/material/Typography';
import TextField from '@mui/material/TextField';
import Button from '@mui/material/Button';
import FormControl from '@mui/material/FormControl';
import { ScrollSafeSelect as Select } from "@/components/common/ScrollSafeSelect";
import MenuItem from '@mui/material/MenuItem';
import Chip from '@mui/material/Chip';
import OutlinedInput from '@mui/material/OutlinedInput';
import Switch from '@mui/material/Switch';
import FormControlLabel from '@mui/material/FormControlLabel';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import Stack from '@mui/material/Stack';
import Divider from '@mui/material/Divider';
import PersonIcon from "@mui/icons-material/Person";
import ContactMailIcon from "@mui/icons-material/ContactMail";
import SecurityIcon from "@mui/icons-material/Security";
import NotesIcon from "@mui/icons-material/Notes";
import SaveIcon from "@mui/icons-material/Save";
import CancelIcon from "@mui/icons-material/Cancel";
import { emailValidation, PHONE_PLACEHOLDER } from "@/utils/validation";
import { useTranslations } from "next-intl";
import { JalaliDatePicker, JalaliDateTimePicker } from "@/components/common/JalaliDatePicker";

interface AddEditFormProps {
  title: string;
  fields: FieldConfig[];
  initialData?: any;
  onSubmit: (data: any) => Promise<void>;
  onCancel: () => void;
  submitButtonText?: string;
  isLoading?: boolean;
  /** Shown in a success toast when submit completes without error */
  successMessage?: string;
  /** Stronger browser autofill suppression (e.g. webmaster creating users / webmasters). */
  disableBrowserAutofill?: boolean;
}

interface FieldConfig {
  key: string;
  label: string;
  type:
  | 'text'
  | 'email'
  | 'tel'
  | 'date'
  | 'datetime'
  | 'password'
  | 'select'
  | 'multiselect'
  | 'textarea'
  | 'switch'
  | 'region'
  | 'country'
  | 'sector'
  | 'sector_multiselect'
  | 'sub_sector_multiselect'
  | 'deal_size_multiselect'
  | 'counterparty';
  required?: boolean;
  options?: { value: string | number; label: string }[];
  validation?: (value: any) => string | null;
  section?: 'basic' | 'contact' | 'security' | 'additional';
  placeholder?: string;
  helperText?: string;
  /** Applied as TextField `inputProps.maxLength` when set. */
  maxLength?: number;
}

// Field sections configuration
const FIELD_SECTIONS = {
  basic: { titleKey: 'sections.basic', icon: PersonIcon, color: 'primary.main' },
  contact: { titleKey: 'sections.contact', icon: ContactMailIcon, color: 'info.main' },
  security: { titleKey: 'sections.security', icon: SecurityIcon, color: 'warning.main' },
  additional: { titleKey: 'sections.additional', icon: NotesIcon, color: 'success.main' },
};

const ITEM_HEIGHT = 48;
const ITEM_PADDING_TOP = 8;
const MenuProps = {
  PaperProps: {
    style: {
      maxHeight: ITEM_HEIGHT * 4.5 + ITEM_PADDING_TOP,
      width: 250,
    },
  },
};

const BufferedTextareaField = React.memo(function BufferedTextareaField({
  value,
  onCommit,
  ...props
}: {
  value: string;
  onCommit: (value: string) => void;
  [key: string]: any;
}) {
  const [localValue, setLocalValue] = useState(value ?? "");

  useEffect(() => {
    setLocalValue(value ?? "");
  }, [value]);

  return (
    <TextField
      {...props}
      value={localValue}
      onChange={(e) => setLocalValue(e.target.value)}
      onBlur={() => onCommit(localValue)}
    />
  );
});

const AddEditForm: React.FC<AddEditFormProps> = ({
  title,
  fields,
  initialData = {},
  onSubmit,
  onCancel,
  submitButtonText,
  isLoading = false,
  successMessage,
  disableBrowserAutofill = false,
}) => {
  const t = useTranslations("common.shared");
  const tValidation = useTranslations("common.validation");
  const theme = useTheme();
  const autofillIsolationTokenRef = useRef<string | null>(null);
  if (disableBrowserAutofill && autofillIsolationTokenRef.current === null) {
    autofillIsolationTokenRef.current =
      typeof globalThis !== "undefined" && typeof globalThis.crypto?.randomUUID === "function"
        ? globalThis.crypto.randomUUID()
        : `nf-${Math.random().toString(36).slice(2, 14)}`;
  }

  const getFieldAutoComplete = (field: FieldConfig): string | undefined => {
    if (!disableBrowserAutofill || autofillIsolationTokenRef.current === null) return undefined;
    if (field.type === "password") return "new-password";
    return `section-${autofillIsolationTokenRef.current}-${field.key}`;
  };

  const [formData, setFormData] = useState<any>(initialData);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  // Sync default user_level_id when initialData gets it from API (e.g. after options load)
  useEffect(() => {
    const nextLevel = initialData?.user_level_id;
    if (nextLevel != null && nextLevel !== 0 && (formData.user_level_id === 0 || formData.user_level_id == null)) {
      setFormData((prev: any) => ({ ...prev, user_level_id: nextLevel }));
    }
  }, [initialData?.user_level_id]);
  const [notification, setNotification] = useState<{
    open: boolean;
    message: string;
    severity: 'success' | 'error' | 'info' | 'warning';
  }>({
    open: false,
    message: '',
    severity: 'success',
  });

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev: any) => {
      const next = { ...prev, [field]: value };
      // When region changes, clear country so dependent select refetches
      if (field === "region_id") {
        next.country_id = "";
      }
      return next;
    });

    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => ({
        ...prev,
        [field]: '',
      }));
    }
  };

  const showNotification = (message: string, severity: 'success' | 'error' | 'info' | 'warning') => {
    setNotification({
      open: true,
      message,
      severity,
    });
  };

  const handleCloseNotification = () => {
    setNotification(prev => ({ ...prev, open: false }));
  };

  const validateForm = () => {
    const newErrors: Record<string, string> = {};

    fields.forEach((field) => {
      const value = formData[field.key];

      if (field.required && (!value || (typeof value === 'string' && !value.trim()))) {
        newErrors[field.key] = t("validation.required", { field: field.label });
      }

      if (field.validation && value) {
        const error = field.validation(value);
        if (error) {
          newErrors[field.key] = error;
        }
      }

      // Built-in validations
      if (field.type === 'email' && value) {
        const emailError = emailValidation(typeof value === 'string' ? value : String(value), tValidation);
        if (emailError) newErrors[field.key] = emailError;
      }

      if (field.type === 'password' && value && value.length < 8) {
        newErrors[field.key] = t("validation.passwordMinLength", { count: 8 });
      }
    });

    // Check password confirmation only when a password is provided
    const passwordField = fields.find(f => f.key === 'password');
    const confirmField = fields.find(f => f.key === 'password_confirmation');
    const passwordValue = formData.password && String(formData.password).trim();
    if (passwordField && confirmField && passwordValue && formData.password !== formData.password_confirmation) {
      newErrors.password_confirmation = t("validation.passwordMismatch");
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) return;

    setLoading(true);
    try {
      await onSubmit(formData);
      if (successMessage) {
        showNotification(successMessage, 'success');
      }
    } catch (err: any) {
      showNotification(err.message || t("errors.generic"), 'error');
    } finally {
      setLoading(false);
    }
  };

  // Group fields by section
  const groupedFields = fields.reduce((acc, field) => {
    const section = field.section || 'basic';
    if (!acc[section]) acc[section] = [];
    acc[section].push(field);
    return acc;
  }, {} as Record<string, FieldConfig[]>);

  const renderField = (field: FieldConfig) => {
    const value = formData[field.key] ?? (field.type === 'switch' ? false : '');

    if (field.type === "date" || field.type === "datetime") {
      const Picker = field.type === "datetime" ? JalaliDateTimePicker : JalaliDatePicker;
      return (
        <FormControl key={field.key} fullWidth error={!!errors[field.key]} sx={{ mb: 2 }}>
          <Typography
            component="label"
            sx={{
              fontWeight: 500,
              fontSize: "0.875rem",
              color: "text.primary",
              mb: 1,
              display: "block",
            }}
          >
            {field.label} {field.required && <span style={{ color: theme.palette.error.main }}>*</span>}
          </Typography>
          <Picker
            value={typeof value === "string" ? value : ""}
            onChange={(next) => handleInputChange(field.key, next)}
            error={!!errors[field.key]}
            helperText={errors[field.key] || field.helperText}
            sx={{
              "& .MuiOutlinedInput-root": {
                borderRadius: 2,
                "& fieldset": {
                  borderColor: "grey.300",
                },
                "&:hover fieldset": {
                  borderColor: "primary.main",
                },
                "&.Mui-focused fieldset": {
                  borderColor: "primary.main",
                  borderWidth: 2,
                },
              },
            }}
          />
        </FormControl>
      );
    }

    if (field.type === 'switch') {
      return (
        <FormControl key={field.key} fullWidth sx={{ mb: 2, display: 'block' }}>
          <Typography
            component="label"
            sx={{
              fontWeight: 500,
              fontSize: '0.875rem',
              color: 'text.primary',
              mb: 1,
              display: 'block',
            }}
          >
            {field.label}
          </Typography>
          <FormControlLabel
            control={
              <Switch
                checked={Boolean(value)}
                onChange={(e) => handleInputChange(field.key, e.target.checked)}
                color="primary"
              />
            }
            label={field.helperText ? (
              <Typography variant="caption" color="text.secondary">
                {field.helperText}
              </Typography>
            ) : null}
            sx={{ ml: 0, mr: 0 }}
          />
        </FormControl>
      );
    }

    if (field.type === 'select') {
      const selectValue = value === undefined || value === null ? '' : value;
      const selectAc = getFieldAutoComplete(field);
      return (
        <FormControl key={field.key} fullWidth error={!!errors[field.key]} sx={{ mb: 2 }}>
          <Typography
            component="label"
            sx={{
              fontWeight: 500,
              fontSize: '0.875rem',
              color: 'text.primary',
              mb: 1,
              display: 'block',
            }}
          >
            {field.label} {field.required && <span style={{ color: theme.palette.error.main }}>*</span>}
          </Typography>

          <Select
            value={selectValue}
            onChange={(e) => handleInputChange(field.key, e.target.value === '' ? '' : e.target.value)}
            displayEmpty
            size="small"
            inputProps={selectAc ? { autoComplete: selectAc } : undefined}
            sx={{
              borderRadius: 2,
              '& .MuiOutlinedInput-notchedOutline': {
                borderColor: 'grey.300',
              },
              '&:hover .MuiOutlinedInput-notchedOutline': {
                borderColor: 'primary.main',
              },
            }}
          >
            <MenuItem value="">
              <em>{t("selectField", { field: field.label })}</em>
            </MenuItem>
            {field.options?.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>

          {errors[field.key] && (
            <Typography color="error" variant="caption" sx={{ mt: 0.5 }}>
              {errors[field.key]}
            </Typography>
          )}
        </FormControl>
      );
    }

    if (field.type === 'multiselect') {
      const selectedValues = Array.isArray(value) ? value : [];
      const multiAc = getFieldAutoComplete(field);

      return (
        <FormControl key={field.key} fullWidth error={!!errors[field.key]} sx={{ mb: 2 }}>
          <Typography
            component="label"
            sx={{
              fontWeight: 500,
              fontSize: '0.875rem',
              color: 'text.primary',
              mb: 1,
              display: 'block',
            }}
          >
            {field.label} {field.required && <span style={{ color: theme.palette.error.main }}>*</span>}
          </Typography>

          <Select
            multiple
            value={selectedValues}
            onChange={(e) => handleInputChange(field.key, e.target.value)}
            input={
              <OutlinedInput
                size="small"
                {...(multiAc ? { inputProps: { autoComplete: multiAc } } : {})}
              />
            }
            renderValue={(selected) => (
              <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
                {(selected as (string | number)[]).map((val) => (
                  <Chip
                    key={val}
                    label={field.options?.find(o => o.value == val || String(o.value) === String(val))?.label ?? String(val)}
                    size="small"
                    sx={{ height: 24, fontSize: '0.75rem' }}
                  />
                ))}
              </Box>
            )}
            MenuProps={MenuProps}
            sx={{
              borderRadius: 2,
              '& .MuiOutlinedInput-notchedOutline': {
                borderColor: 'grey.300',
              },
              '&:hover .MuiOutlinedInput-notchedOutline': {
                borderColor: 'primary.main',
              },
            }}
          >
            {field.options?.map((option) => (
              <MenuItem key={option.value} value={option.value}>
                {option.label}
              </MenuItem>
            ))}
          </Select>

          {(errors[field.key] || field.helperText) && (
            <Typography color={errors[field.key] ? 'error' : 'text.secondary'} variant="caption" sx={{ mt: 0.5 }}>
              {errors[field.key] || field.helperText}
            </Typography>
          )}
        </FormControl>
      );
    }

    return (
      <FormControl key={field.key} fullWidth error={!!errors[field.key]} sx={{ mb: 2 }}>
        <Typography
          component="label"
          sx={{
            fontWeight: 500,
            fontSize: '0.875rem',
            color: 'text.primary',
            mb: 1,
            display: 'block',
          }}
        >
          {field.label} {field.required && <span style={{ color: theme.palette.error.main }}>*</span>}
        </Typography>

        {field.type === "textarea" && field.key === "about" ? (
          <BufferedTextareaField
            value={typeof value === "string" ? value : ""}
            onCommit={(nextValue) => handleInputChange(field.key, nextValue)}
            type={field.type}
            variant="outlined"
            size="small"
            multiline
            rows={4}
            placeholder={field.placeholder}
            error={!!errors[field.key]}
            helperText={errors[field.key] || field.helperText}
            inputProps={{
              ...(field.maxLength != null ? { maxLength: field.maxLength } : {}),
              ...(getFieldAutoComplete(field) ? { autoComplete: getFieldAutoComplete(field) } : {}),
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                borderRadius: 2,
                '& fieldset': {
                  borderColor: 'grey.300',
                },
                '&:hover fieldset': {
                  borderColor: 'primary.main',
                },
                '&.Mui-focused fieldset': {
                  borderColor: 'primary.main',
                  borderWidth: 2,
                },
              },
            }}
          />
        ) : (
          <TextField
            type={field.type}
            value={value}
            onChange={(e) => handleInputChange(field.key, e.target.value)}
            variant="outlined"
            size="small"
            multiline={field.type === 'textarea'}
            rows={field.type === 'textarea' ? 4 : 1}
            placeholder={field.type === 'tel' ? (field.placeholder ?? PHONE_PLACEHOLDER) : field.placeholder}
            error={!!errors[field.key]}
            helperText={errors[field.key] || field.helperText}
            inputProps={{
              ...(field.type === "textarea" && field.maxLength != null ? { maxLength: field.maxLength } : {}),
              ...(getFieldAutoComplete(field) ? { autoComplete: getFieldAutoComplete(field) } : {}),
            }}
            sx={{
              '& .MuiOutlinedInput-root': {
                borderRadius: 2,
                '& fieldset': {
                  borderColor: 'grey.300',
                },
                '&:hover fieldset': {
                  borderColor: 'primary.main',
                },
                '&.Mui-focused fieldset': {
                  borderColor: 'primary.main',
                  borderWidth: 2,
                },
              },
            }}
          />
        )}
      </FormControl>
    );
  };

  const renderSection = (sectionKey: string, sectionFields: FieldConfig[]) => {
    const section = FIELD_SECTIONS[sectionKey as keyof typeof FIELD_SECTIONS];
    const Icon = section?.icon || PersonIcon;

    return (
      <Paper
        key={sectionKey}
        elevation={0}
        sx={{
          p: 3,
          mb: 3,
          border: '1px solid',
          borderColor: 'grey.200',
          borderRadius: 3,
          backgroundColor: 'background.paper',
          transition: 'all 0.2s ease-in-out',
          '&:hover': {
            borderColor: 'primary.light',
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          }
        }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
          <Box
            sx={{
              width: 40,
              height: 40,
              borderRadius: 2,
              backgroundColor: section?.color || 'primary.main',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              mr: 2,
              color: 'white',
            }}
          >
            <Icon sx={{ fontSize: 20 }} />
          </Box>
          <Typography variant="h6" sx={{ fontWeight: 600, color: 'text.primary' }}>
            {section ? t(section.titleKey) : t("sections.information")}
          </Typography>
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: {
              xs: '1fr',
              sm: 'repeat(auto-fit, minmax(280px, 1fr))',
              md: 'repeat(auto-fit, minmax(300px, 1fr))',
            },
            gap: 2,
          }}
        >
          {sectionFields.map((field) => (
            <Box
              key={field.key}
              sx={{
                minWidth: 0,
                ...(field.type === 'textarea' && {
                  gridColumn: { xs: 'auto', sm: '1 / -1' },
                }),
              }}
            >
              {renderField(field)}
            </Box>
          ))}
        </Box>
      </Paper>
    );
  };

  return (
    <>
      <Box component="form" onSubmit={handleSubmit} autoComplete={disableBrowserAutofill ? "off" : undefined}>
        {/* Header */}
        <Paper
          elevation={0}
          className="addedit-form-header"
          sx={{
            p: 3,
            mb: 3,
            background: 'linear-gradient(135deg, #f8fafc 0%, #f1f5f9 100%)',
            border: '1px solid',
            borderColor: 'grey.200',
            borderRadius: 3,
          }}
        >
          <Typography
            variant="h4"
            sx={{
              fontWeight: 700,
              color: 'text.primary',
              mb: 1,
              fontSize: { xs: '1.5rem', md: '2rem' }
            }}
          >
            {title}
          </Typography>
          <Typography variant="body1" color="text.secondary">
            {t("addEdit.description", { title })}
          </Typography>
        </Paper>

        {/* Form Sections */}
        <Stack spacing={0}>
          {Object.entries(groupedFields).map(([sectionKey, sectionFields]) =>
            renderSection(sectionKey, sectionFields)
          )}
        </Stack>

        {/* Action Buttons */}
        <Paper
          elevation={0}
          sx={{
            p: 3,
            border: '1px solid',
            borderColor: 'grey.200',
            borderRadius: 3,
            backgroundColor: 'background.paper',
          }}
        >
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              gap: 2,
              justifyContent: { xs: 'stretch', sm: 'flex-start' },
              flexDirection: { xs: 'column', sm: 'row' },
            }}
          >
            <Button
              type="button"
              variant="outlined"
              onClick={onCancel}
              disabled={loading}
              startIcon={<CancelIcon />}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                fontWeight: 500,
                minWidth: { xs: '100%', sm: 120 },
                py: 1.5,
              }}
            >
              {t("actions.cancel")}
            </Button>

            <Button
              type="submit"
              variant="contained"
              disabled={loading || isLoading}
              startIcon={loading ? <CircularProgress size={16} color="inherit" /> : <SaveIcon />}
              sx={{
                borderRadius: 2,
                textTransform: 'none',
                fontWeight: 500,
                minWidth: { xs: '100%', sm: 140 },
                py: 1.5,
                boxShadow: 2,
                '&:hover': {
                  boxShadow: 4,
                }
              }}
            >
              {loading ? t("actions.creating") : (submitButtonText ?? t("actions.save"))}
            </Button>
          </Box>
        </Paper>
      </Box>

      {/* Notification Snackbar */}
      <Snackbar
        open={notification.open}
        autoHideDuration={6000}
        onClose={handleCloseNotification}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Alert
          onClose={handleCloseNotification}
          severity={notification.severity}
          sx={{ width: '100%' }}
        >
          {notification.message}
        </Alert>
      </Snackbar>
    </>
  );
};

export default AddEditForm;