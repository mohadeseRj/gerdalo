"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CheckCircleOutlineIcon from "@mui/icons-material/CheckCircleOutline";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "@mui/material/styles";
import Image from "next/image";
import { contactService } from "@/services/contactService";
import { ApiError } from "@/lib/api-client";
import type { ContactSubmitRequest } from "@/types/contact";
import Button from "@mui/material/Button";
import {
  BORDER,
  INK,
  MUTED,
  radii,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";

const PROMO_IMAGE = "/images/contact_us/paper-plane-chat-illustration.webp";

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

type FieldErrors = Partial<Record<keyof FormState, string>>;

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

function mapApiFieldErrors(errors: Record<string, string | string[]>): FieldErrors {
  const next: FieldErrors = {};
  for (const [key, value] of Object.entries(errors)) {
    const mapped =
      key === "body" ? "message" : key === "email" || key === "phone_number" ? "contact" : key;
    next[mapped as keyof FormState] = Array.isArray(value) ? value[0] : String(value);
  }
  return next;
}

const fieldBaseSx = {
  width: "100%",
  fontFamily: "var(--fontFamily)",
  fontSize: 14.5,
  lineHeight: 1.5,
  color: INK,
  bgcolor: WHITE,
  border: "1px solid color-mix(in srgb, var(--line) 92%, var(--ink-900))",
  borderRadius: "12px",
  px: 1.75,
  py: 0,
  minHeight: 48,
  outline: "none",
  transition: "border-color 0.2s ease, box-shadow 0.2s ease",
  "&::placeholder": { color: MUTED, opacity: 1 },
  "&:hover": { borderColor: "color-mix(in srgb, var(--ink-900) 22%, var(--line))" },
  "&:focus": {
    borderColor: YELLOW,
    boxShadow: "0 0 0 3px color-mix(in srgb, var(--yellow-500) 24%, transparent)",
  },
  "&.error": {
    borderColor: "var(--danger)",
    boxShadow: "0 0 0 3px color-mix(in srgb, var(--danger) 18%, transparent)",
  },
} as const;

const labelSx = { display: "block", color: INK, fontWeight: 600, fontSize: 13, mb: 1 } as const;
const errorSx = { color: "var(--danger)", fontSize: 12.5, mt: 0.75, fontWeight: 600 } as const;

const arrowButtonSx = (isRtl: boolean) =>
  ({
    borderRadius: radii.pill,
    minHeight: 50,
    "& .arrow": { transition: "transform 0.2s ease" },
    "&:hover .arrow": { transform: isRtl ? "translateX(-3px)" : "translateX(3px)" },
  }) as const;

function SubmitArrow({ isRtl }: { isRtl: boolean }) {
  return (
    <ArrowForwardIcon className="arrow" sx={{ fontSize: 18, transform: isRtl ? "scaleX(-1)" : "none" }} />
  );
}

function FieldLabel({ id, label, required }: { id: string; label: string; required?: boolean }) {
  return (
    <Typography component="label" htmlFor={id} id={`${id}-label`} sx={labelSx}>
      {label}
      {required && (
        <Box component="span" sx={{ color: "var(--danger)", marginInlineStart: "4px" }} aria-hidden>
          *
        </Box>
      )}
    </Typography>
  );
}

function FieldError({ id, error }: { id: string; error?: string }) {
  if (!error) return null;
  return (
    <Typography id={`${id}-error`} role="alert" sx={errorSx}>
      {error}
    </Typography>
  );
}

export default function ContactForm() {
  const t = useTranslations("common.website.contact");
  const locale = useLocale();
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const dir = isRtl ? "rtl" : "ltr";

  const [form, setForm] = useState<FormState>(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});

  const clearFieldError = (field: keyof FormState) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const setFieldValue = <K extends keyof FormState>(field: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setSubmitError(null);
    clearFieldError(field);
  };

  const handleTextChange =
    (field: Exclude<keyof FormState, "subject">) =>
    (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      setFieldValue(field, e.target.value);
    };

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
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

  const handleSubmit = async (e: FormEvent) => {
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
      const contactValue = form.contact.trim();
      // Opened from an order: its number goes with the message (D-17).
      const order = Number(new URLSearchParams(window.location.search).get("order"));
      // Opened from "report this page": the designer goes with it too (D-17).
      const designer = new URLSearchParams(window.location.search).get("designer")?.slice(0, 191);
      const payload: ContactSubmitRequest = {
        name: form.name.trim(),
        body: `${subjectLabel}\n\n${form.message.trim()}`,
        ...(Number.isSafeInteger(order) && order > 0 && { order_number: order }),
        ...(designer && { designer }),
        ...(isEmail(contactValue) ? { email: contactValue } : { phone_number: contactValue }),
      };
      await contactService.submit(locale, payload);
      setSuccess(true);
      setForm(initialForm);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.errors) setFieldErrors(mapApiFieldErrors(err.errors));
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
          p: { xs: 3.5, xmd: 5 },
          borderRadius: "20px",
          bgcolor: WHITE,
          border: `1px solid ${BORDER}`,
          boxShadow: softShadow,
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
        <Typography component="h3" sx={{ color: INK, fontWeight: 800, fontSize: { xs: 20, xmd: 22 }, mb: 1 }}>
          {t("successTitle")}
        </Typography>
        <Typography sx={{ color: MUTED, fontSize: 15, lineHeight: 1.8, maxWidth: 360, mb: 3 }}>
          {t("successMessage")}
        </Typography>
        <Button
          type="button"
          variant="contained"
          onClick={() => setSuccess(false)}
          sx={{ ...arrowButtonSx(isRtl), px: 3.5 }}>
          {t("sendAgain")}
          <SubmitArrow isRtl={isRtl} />
        </Button>
      </Box>
    );
  }

  const subjectOptions = SUBJECT_KEYS.map((key) => ({
    value: key,
    label: t(`subjects.${key}`),
  }));

  return (
    <Box
      component="form"
      data-ui="classic"
      onSubmit={handleSubmit}
      noValidate
      dir={dir}
      sx={{
        position: "relative",
        p: { xs: 2, md: 2.5, xmd: 2.75 },
        borderRadius: "20px",
        bgcolor: WHITE,
        border: `1px solid ${BORDER}`,
        boxShadow: softShadow,
      }}>
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", xmd: "row" },
          alignItems: "stretch",
          gap: { xs: 2.5, xmd: 3 },
        }}>
        <Box
          sx={{
            flex: { xmd: "1 1 70%" },
            minWidth: 0,
            order: { xs: 2, xmd: 0 },
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            py: { xmd: 1.5 },
            px: { xs: 0.5, md: 1, xmd: 1.5 },
          }}>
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
              onChange={handleTextChange("website_url")}
            />
          </Box>

          <Box sx={{ display: "grid", gap: { xs: 2.25, xmd: 2.75 } }}>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "1fr",
                  md: "repeat(2, minmax(0, 1fr))",
                  xmd: "repeat(3, minmax(0, 1fr))",
                },
                gap: { xs: 2.25, xmd: 2 },
              }}>
              <Field
                id="contact-name"
                label={t("fields.name")}
                placeholder={t("placeholders.name")}
                autoComplete="name"
                value={form.name}
                onChange={handleTextChange("name")}
                error={fieldErrors.name}
                required
                dir={dir}
              />

              <Field
                id="contact-method"
                label={t("fields.contact")}
                placeholder={t("placeholders.contact")}
                autoComplete="on"
                value={form.contact}
                onChange={handleTextChange("contact")}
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
                onChange={(value) => setFieldValue("subject", value as SubjectKey | "")}
                error={fieldErrors.subject}
                required
                dir={dir}
                options={subjectOptions}
              />
            </Box>

            <Field
              id="contact-message"
              label={t("fields.message")}
              placeholder={t("placeholders.message")}
              value={form.message}
              onChange={handleTextChange("message")}
              error={fieldErrors.message}
              required
              multiline
              rows={6}
              dir={dir}
            />

            <Button
              type="submit"
              variant="contained"
              disabled={submitting}
              sx={{
                ...arrowButtonSx(isRtl),
                mt: { xs: 0.5, xmd: 1 },
                alignSelf: { xs: "stretch", md: "flex-end" },
                px: { xs: 3, md: 4.5 },
                "&:hover": {
                  "& .arrow": { transform: isRtl ? "translateX(-3px)" : "translateX(3px)" },
                },
              }}>
              {submitting ? t("sending") : t("sendMessage")}
              {!submitting && <SubmitArrow isRtl={isRtl} />}
            </Button>
          </Box>
        </Box>

        <Box
          sx={{
            flex: { xmd: "0 0 28%" },
            order: { xs: 1, xmd: 0 },
            minWidth: 0,
            display: "flex",
            flexDirection: { xs: "row-reverse", xmd: "column" },
            alignItems: "center",
            justifyContent: "center",
            textAlign: { xs: "right", xmd: "center" },
            bgcolor: "var(--paper-100)",
            borderRadius: "18px",
            px: { xs: 2, xmd: 2.75 },
            py: { xs: 2, xmd: 4 },
            gap: { xs: 1.5, xmd: 2.25 },
          }}>
          <Box
            sx={{
              position: "relative",
              width: { xs: 120, md: 140, xmd: 150 },
              height: { xs: 120, md: 140, xmd: 150 },
              flexShrink: 0,
              minWidth: 80,
              flex: { xs: 1, xmd: "initial" },
            }}>
            <Image
              src={PROMO_IMAGE}
              alt=""
              fill
              sizes="(max-width: 900px) 140px, 150px"
              style={{ objectFit: "contain" }}
            />
          </Box>

          <Box sx={{ textAlign: { xs: "start", xmd: "center" } }}>
            <Typography
              component="h3"
              sx={{
                color: INK,
                fontWeight: 800,
                fontSize: { xs: 17, xmd: 18 },
                lineHeight: 1.45,
                maxWidth: 240,
                mb: 1,
              }}>
              {t("formTitle")}
            </Typography>
            <Typography
              sx={{
                color: MUTED,
                fontSize: { xs: 12.5, xmd: 13 },
                lineHeight: 1.85,
                maxWidth: 240,
                mx: "auto",
              }}>
              {t("formSubtitle")}
            </Typography>
          </Box>

          <Box
            aria-hidden
            sx={{
              display: { xs: "none", xmd: "flex" },
              alignItems: "center",
              justifyContent: "center",
              gap: 0.75,
              mt: { xs: 0.5, xmd: 1 },
            }}>
            {[0, 1, 2].map((i) => (
              <Box
                key={i}
                sx={{
                  width: 6,
                  height: 6,
                  borderRadius: "50%",
                  bgcolor: YELLOW,
                  opacity: i === 1 ? 1 : 0.45,
                }}
              />
            ))}
          </Box>
        </Box>
      </Box>
    </Box>
  );
}

type FieldProps = {
  id: string;
  label: string;
  placeholder?: string;
  value: string;
  onChange: (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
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
  const InputTag = multiline ? "textarea" : "input";

  return (
    <Box>
      <FieldLabel id={id} label={label} required={required} />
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
        aria-describedby={error ? `${id}-error` : undefined}
        placeholder={placeholder ?? label}
        dir={dir}
        className={error ? "error" : undefined}
        sx={{
          ...fieldBaseSx,
          resize: multiline ? "vertical" : undefined,
          minHeight: multiline ? 148 : 48,
          py: multiline ? 1.5 : "12px",
          lineHeight: multiline ? 1.75 : 1.45,
          textAlign: inputAlign,
        }}
      />
      <FieldError id={id} error={error} />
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
  const listboxId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const selectedIndex = options.findIndex((option) => option.value === value);
  const [activeIndex, setActiveIndex] = useState(selectedIndex >= 0 ? selectedIndex : 0);
  const selectedLabel = options.find((option) => option.value === value)?.label;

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
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  const selectOption = (nextValue: string) => {
    onChange(nextValue);
    setOpen(false);
  };

  const openList = (index?: number) => {
    setActiveIndex(index ?? (selectedIndex >= 0 ? selectedIndex : 0));
    setOpen(true);
  };

  const onTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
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

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>) => {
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
      <FieldLabel id={id} label={label} required={required} />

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
        aria-describedby={error ? `${id}-error` : undefined}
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
          color: value ? INK : MUTED,
          py: 0,
          ...(open && {
            borderColor: YELLOW,
            boxShadow: "0 0 0 3px color-mix(in srgb, var(--yellow-500) 24%, transparent)",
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

      <FieldError id={id} error={error} />
    </Box>
  );
}
