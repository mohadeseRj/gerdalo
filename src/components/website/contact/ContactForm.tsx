"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "@mui/material/styles";
import { contactService } from "@/services/contactService";
import { ApiError } from "@/lib/api-client";
import type { ContactSubmitRequest } from "@/types/contact";
import {
  BORDER,
  INK,
  MUTED,
  primaryButtonSx,
  radii,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";

const SUBJECT_KEYS = [
  "orderTracking",
  "productQuestion",
  "prePurchaseHelp",
  "paymentBilling",
  "shippingDelivery",
  "returnsExchange",
  "partnership",
  "other",
] as const;

type SubjectKey = (typeof SUBJECT_KEYS)[number];

type FormState = {
  name: string;
  contact: string;
  subject: SubjectKey | "";
  message: string;
  website_url: string;
};

const initialForm: FormState = {
  name: "",
  contact: "",
  subject: "",
  message: "",
  website_url: "",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isEmail(value: string): boolean {
  return EMAIL_RE.test(value.trim());
}

function isPhone(value: string): boolean {
  const trimmed = value.trim();
  const digits = trimmed.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 && /^[+\d][\d\s\-().]*$/.test(trimmed);
}

function isEmailOrPhone(value: string): boolean {
  return isEmail(value) || isPhone(value);
}

const fieldBaseSx = {
  width: "100%",
  fontFamily: "var(--fontFamily)",
  fontSize: 15,
  color: INK,
  bgcolor: WHITE,
  border: `1px solid ${BORDER}`,
  borderRadius: radii.md,
  px: 1.75,
  py: 1.5,
  outline: "none",
  transition: "border-color 0.2s ease, box-shadow 0.2s ease",
  "&::placeholder": { color: MUTED, opacity: 1 },
  "&:hover": { borderColor: "color-mix(in srgb, var(--ink-900) 28%, var(--line))" },
  "&:focus": {
    borderColor: YELLOW,
    boxShadow: "0 0 0 3px color-mix(in srgb, var(--yellow-500) 28%, transparent)",
  },
  "&.error": {
    borderColor: "var(--danger)",
    boxShadow: "0 0 0 3px color-mix(in srgb, var(--danger) 18%, transparent)",
  },
} as const;

export default function ContactForm() {
  const t = useTranslations("common.website.contact");
  const locale = useLocale();
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";

  const [form, setForm] = useState<FormState>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleChange =
    (field: Exclude<keyof FormState, "subject">) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setForm((prev) => ({ ...prev, [field]: e.target.value }));
      setSubmitError(null);
      setFieldErrors((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
    };

  const handleSubjectChange = (value: string) => {
    setForm((prev) => ({ ...prev, subject: value as SubjectKey | "" }));
    setSubmitError(null);
    setFieldErrors((prev) => {
      if (!prev.subject) return prev;
      const next = { ...prev };
      delete next.subject;
      return next;
    });
  };

  const validate = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!form.name.trim()) errors.name = t("validation.required", { field: t("fields.name") });
    if (!form.contact.trim()) {
      errors.contact = t("validation.required", { field: t("fields.contact") });
    } else if (!isEmailOrPhone(form.contact)) {
      errors.contact = t("validation.contact");
    }
    if (!form.subject) errors.subject = t("validation.required", { field: t("fields.subject") });
    if (!form.message.trim()) errors.message = t("validation.message");
    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSuccess(false);

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    if (form.website_url.trim()) {
      setSuccess(true);
      setForm(initialForm);
      return;
    }

    setSubmitting(true);
    try {
      const subjectLabel = form.subject ? t(`subjects.${form.subject}`) : form.subject;
      const body = `${subjectLabel}\n\n${form.message.trim()}`;
      const contactValue = form.contact.trim();
      const payload: ContactSubmitRequest = {
        name: form.name.trim(),
        body,
        ...(isEmail(contactValue)
          ? { email: contactValue }
          : { phone_number: contactValue }),
      };
      await contactService.submit(locale, payload);
      setSuccess(true);
      setForm(initialForm);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.errors) {
          const next: Record<string, string> = {};
          for (const [k, v] of Object.entries(err.errors)) {
            const mapped =
              k === "body"
                ? "message"
                : k === "email" || k === "phone_number"
                  ? "contact"
                  : k;
            next[mapped] = Array.isArray(v) ? v[0] : String(v);
          }
          setFieldErrors(next);
        }
      } else {
        setSubmitError(t("genericError"));
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <Box
        role="status"
        aria-live="polite"
        sx={{
          p: { xs: 3, md: 4 },
          borderRadius: radii.lg,
          bgcolor: WHITE,
          border: `1px solid ${BORDER}`,
          textAlign: "center",
          minHeight: 320,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
        }}>
        <Box
          sx={{
            width: 56,
            height: 56,
            borderRadius: "50%",
            bgcolor: "var(--yellow-100)",
            display: "grid",
            placeItems: "center",
            mb: 2.5,
          }}>
          <CheckCircleOutlineIcon sx={{ color: INK, fontSize: 28 }} />
        </Box>
        <Typography component="h3" sx={{ color: INK, fontWeight: 800, fontSize: { xs: 20, md: 22 }, mb: 1 }}>
          {t("successTitle")}
        </Typography>
        <Typography sx={{ color: MUTED, fontSize: 15, lineHeight: 1.8, maxWidth: 360, mb: 3 }}>
          {t("successMessage")}
        </Typography>
        <Button
          type="button"
          onClick={() => setSuccess(false)}
          sx={{
            ...primaryButtonSx,
            px: 3,
            "& .arrow": { transition: "transform 0.2s ease" },
            "&:hover .arrow": { transform: isRtl ? "translateX(-3px)" : "translateX(3px)" },
          }}>
          {t("sendAgain")}
          <ArrowForwardIcon
            className="arrow"
            sx={{ fontSize: 18, transform: isRtl ? "scaleX(-1)" : "none" }}
          />
        </Button>
      </Box>
    );
  }

  return (
    <Box
      component="form"
      onSubmit={handleSubmit}
      noValidate
      dir={isRtl ? "rtl" : "ltr"}
      sx={{
        position: "relative",
        p: { xs: 2.5, sm: 3.5 },
        borderRadius: radii.lg,
        bgcolor: WHITE,
        border: `1px solid ${BORDER}`,
        boxShadow: "var(--shadow-card)",
      }}>
      <Typography component="h3" sx={{ color: INK, fontWeight: 800, fontSize: { xs: 20, md: 22 }, mb: 0.75 }}>
        {t("formTitle")}
      </Typography>
      <Typography sx={{ color: MUTED, fontSize: 14, lineHeight: 1.8, mb: 3.5 }}>{t("formSubtitle")}</Typography>

      {submitError && (
        <Box
          role="alert"
          sx={{
            mb: 2.5,
            px: 2,
            py: 1.5,
            borderRadius: radii.sm,
            bgcolor: "var(--danger-bg)",
            color: "var(--danger)",
            fontSize: 14,
            fontWeight: 600,
          }}>
          {submitError}
        </Box>
      )}

      <Box
        component="span"
        sx={{
          position: "absolute",
          width: 1,
          height: 1,
          p: 0,
          m: "-1px",
          overflow: "hidden",
          clip: "rect(0, 0, 0, 0)",
          whiteSpace: "nowrap",
          border: 0,
        }}>
        <input
          tabIndex={-1}
          autoComplete="off"
          aria-hidden
          name="website_url"
          value={form.website_url}
          onChange={(e) => setForm((p) => ({ ...p, website_url: e.target.value }))}
        />
      </Box>

      <Box sx={{ display: "grid", gap: 2.5 }}>
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", lg: "repeat(3, minmax(0, 1fr))" },
            gap: 2.5,
          }}>
          <Field
            id="contact-name"
            label={t("fields.name")}
            placeholder={t("placeholders.name")}
            autoComplete="name"
            value={form.name}
            onChange={handleChange("name")}
            error={fieldErrors.name}
            required
            dir={isRtl ? "rtl" : "ltr"}
          />

          <Field
            id="contact-method"
            label={t("fields.contact")}
            placeholder={t("placeholders.contact")}
            type="text"
            autoComplete="on"
            value={form.contact}
            onChange={handleChange("contact")}
            error={fieldErrors.contact}
            required
            dir="ltr"
            inputAlign={isRtl ? "right" : "left"}
          />

          <SelectField
            id="contact-subject"
            label={t("fields.subject")}
            placeholder={t("placeholders.subject")}
            value={form.subject}
            onChange={handleSubjectChange}
            error={fieldErrors.subject}
            required
            dir={isRtl ? "rtl" : "ltr"}
            options={SUBJECT_KEYS.map((key) => ({
              value: key,
              label: t(`subjects.${key}`),
            }))}
          />
        </Box>

        <Field
          id="contact-message"
          label={t("fields.message")}
          placeholder={t("placeholders.message")}
          value={form.message}
          onChange={handleChange("message")}
          error={fieldErrors.message}
          required
          multiline
          rows={5}
          dir={isRtl ? "rtl" : "ltr"}
        />

        <Button
          type="submit"
          disabled={submitting}
          disableElevation
          sx={{
            ...primaryButtonSx,
            mt: 0.5,
            py: 1.6,
            width: { xs: "100%", sm: "auto" },
            justifySelf: "end",
            "& .arrow": { transition: "transform 0.2s ease" },
            "&:hover .arrow": { transform: isRtl ? "translateX(-3px)" : "translateX(3px)" },
          }}>
          {submitting ? t("sending") : t("sendMessage")}
          {!submitting && (
            <ArrowForwardIcon
              className="arrow"
              sx={{ fontSize: 18, transform: isRtl ? "scaleX(-1)" : "none" }}
            />
          )}
        </Button>
      </Box>
    </Box>
  );
}

type FieldProps = {
  id: string;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
  error?: string;
  required?: boolean;
  type?: string;
  autoComplete?: string;
  multiline?: boolean;
  rows?: number;
  dir?: "ltr" | "rtl";
  inputAlign?: "left" | "right";
};

function Field({
  id,
  label,
  placeholder,
  value,
  onChange,
  error,
  required,
  type = "text",
  autoComplete,
  multiline,
  rows = 4,
  dir,
  inputAlign,
}: FieldProps) {
  const errorId = `${id}-error`;
  const InputTag = multiline ? "textarea" : "input";

  return (
    <Box>
      <Typography
        component="label"
        htmlFor={id}
        sx={{ display: "block", color: INK, fontWeight: 600, fontSize: 13.5, mb: 1 }}>
        {label}
        {required && (
          <Box component="span" sx={{ color: "var(--danger)", ml: 0.35 }} aria-hidden>
            *
          </Box>
        )}
      </Typography>
      <Box
        component={InputTag}
        id={id}
        name={id}
        value={value}
        onChange={onChange}
        required={required}
        autoComplete={autoComplete}
        type={multiline ? undefined : type}
        rows={multiline ? rows : undefined}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        placeholder={placeholder ?? label}
        dir={dir}
        className={error ? "error" : undefined}
        sx={{
          ...fieldBaseSx,
          resize: multiline ? "vertical" : undefined,
          minHeight: multiline ? rows * 24 : undefined,
          textAlign: inputAlign,
        }}
      />
      {error && (
        <Typography id={errorId} role="alert" sx={{ color: "var(--danger)", fontSize: 12.5, mt: 0.75, fontWeight: 600 }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}

type SelectFieldProps = {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
  required?: boolean;
  dir?: "ltr" | "rtl";
  options: { value: string; label: string }[];
};

function SelectField({
  id,
  label,
  placeholder,
  value,
  onChange,
  error,
  required,
  dir,
  options,
}: SelectFieldProps) {
  const errorId = `${id}-error`;
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const [activeIndex, setActiveIndex] = useState(selectedIndex >= 0 ? selectedIndex : 0);
  const selectedLabel = options.find((option) => option.value === value)?.label;
  const isEmpty = !value;

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const optionEl = listRef.current?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    optionEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const selectOption = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  const openList = (index?: number) => {
    setActiveIndex(index ?? (selectedIndex >= 0 ? selectedIndex : 0));
    setOpen(true);
  };

  const onTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp":
      case "Enter":
      case " ":
        event.preventDefault();
        openList(event.key === "ArrowUp" ? options.length - 1 : selectedIndex >= 0 ? selectedIndex : 0);
        break;
      case "Home":
        event.preventDefault();
        openList(0);
        break;
      case "End":
        event.preventDefault();
        openList(options.length - 1);
        break;
      default:
        break;
    }
  };

  const onListKeyDown = (event: React.KeyboardEvent<HTMLUListElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((prev) => Math.min(prev + 1, options.length - 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((prev) => Math.max(prev - 1, 0));
        break;
      case "Home":
        event.preventDefault();
        setActiveIndex(0);
        break;
      case "End":
        event.preventDefault();
        setActiveIndex(options.length - 1);
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        selectOption(options[activeIndex]?.value ?? "");
        break;
      case "Escape":
        event.preventDefault();
        setOpen(false);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        break;
    }
  };

  return (
    <Box ref={rootRef} sx={{ position: "relative" }}>
      <Typography
        component="label"
        id={`${id}-label`}
        htmlFor={id}
        sx={{ display: "block", color: INK, fontWeight: 600, fontSize: 13.5, mb: 1 }}>
        {label}
        {required && (
          <Box component="span" sx={{ color: "var(--danger)", ml: 0.35 }} aria-hidden>
            *
          </Box>
        )}
      </Typography>

      <input type="hidden" name={id} value={value} />

      <Box
        component="button"
        type="button"
        id={id}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-labelledby={`${id}-label`}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        aria-required={required}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onTriggerKeyDown}
        dir={dir}
        className={error ? "error" : undefined}
        sx={{
          ...fieldBaseSx,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          cursor: "pointer",
          textAlign: "start",
          color: isEmpty ? MUTED : INK,
          ...(open && {
            borderColor: YELLOW,
            boxShadow: "0 0 0 3px color-mix(in srgb, var(--yellow-500) 28%, transparent)",
          }),
        }}>
        <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {selectedLabel ?? placeholder}
        </Box>
        <KeyboardArrowDownIcon
          sx={{
            fontSize: 20,
            color: MUTED,
            flexShrink: 0,
            transition: "transform 0.2s ease",
            transform: open ? "rotate(180deg)" : "none",
          }}
        />
      </Box>

      {open && (
        <Box
          component="ul"
          ref={listRef}
          id={listboxId}
          role="listbox"
          tabIndex={-1}
          aria-labelledby={`${id}-label`}
          onKeyDown={onListKeyDown}
          sx={{
            position: "absolute",
            zIndex: 20,
            insetInline: 0,
            top: "calc(100% + 6px)",
            m: 0,
            p: 0.75,
            listStyle: "none",
            bgcolor: WHITE,
            border: `1px solid ${YELLOW}`,
            borderRadius: radii.md,
            boxShadow: softShadow,
            maxHeight: 260,
            overflowY: "auto",
            outline: "none",
            "&::-webkit-scrollbar": { width: 8 },
            "&::-webkit-scrollbar-thumb": {
              bgcolor: "color-mix(in srgb, var(--ink-900) 18%, transparent)",
              borderRadius: radii.pill,
            },
          }}>
          {options.map((option, index) => {
            const selected = option.value === value;
            const active = index === activeIndex;

            return (
              <Box
                component="li"
                key={option.value}
                id={`${id}-option-${option.value}`}
                role="option"
                data-index={index}
                aria-selected={selected}
                tabIndex={active ? 0 : -1}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    selectOption(option.value);
                  }
                }}
                sx={{
                  px: 1.5,
                  py: 1.15,
                  borderRadius: radii.sm,
                  cursor: "pointer",
                  color: INK,
                  fontSize: 14.5,
                  fontWeight: selected ? 700 : 500,
                  lineHeight: 1.5,
                  transition: "background-color 0.15s ease, color 0.15s ease",
                  bgcolor: selected
                    ? "color-mix(in srgb, var(--yellow-500) 55%, var(--paper-0))"
                    : active
                      ? "var(--yellow-100)"
                      : "transparent",
                  "&:hover": {
                    bgcolor: selected
                      ? "color-mix(in srgb, var(--yellow-500) 65%, var(--paper-0))"
                      : "var(--yellow-100)",
                  },
                }}>
                {option.label}
              </Box>
            );
          })}
        </Box>
      )}

      {error && (
        <Typography id={errorId} role="alert" sx={{ color: "var(--danger)", fontSize: 12.5, mt: 0.75, fontWeight: 600 }}>
          {error}
        </Typography>
      )}
    </Box>
  );
}
