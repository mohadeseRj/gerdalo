"use client";

import React, { useMemo, useState } from "react";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Alert from "@mui/material/Alert";
import SendIcon from "@mui/icons-material/Send";
import { FullWidthLayout, PageHero } from "@/components/website";
import { contactService } from "@/services/contactService";
import { ApiError } from "@/lib/api-client";
import { useLocale, useTranslations } from "next-intl";
import type { ContactSubmitRequest } from "@/types/contact";
import { buildContactChannels } from "@/lib/contact-channels";
import { BORDER, INK, MUTED, primaryButtonSx, SOFT, TEAL, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import { useTheme } from "@mui/material/styles";

type ContactFormState = Omit<ContactSubmitRequest, "company_name" | "phone_number"> & {
  company_name: string;
  phone_number: string;
  website_url: string;
};

const initialForm: ContactFormState = {
  name: "",
  email: "",
  body: "",
  company_name: "",
  phone_number: "",
  website_url: "",
};

export default function ContactPageClient() {
  const t = useTranslations("common.website.contact");
  const tChannels = useTranslations("common.contactChannels");
  const locale = useLocale();
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const channels = useMemo(() => buildContactChannels(tChannels), [tChannels]);

  const fieldSx = {
    "& .MuiInputBase-input": {
      textAlign: "start" as const,
    },
    "& .MuiFormHelperText-root": {
      textAlign: "start" as const,
    },
  };

  const [form, setForm] = useState(initialForm);
  const [submitting, setSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const handleChange = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setForm((prev) => ({ ...prev, [field]: e.target.value }));
    setSubmitError(null);
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setFieldErrors({});
    setSubmitSuccess(null);
    if (form.website_url.trim()) {
      setSubmitSuccess(t("successMessage"));
      setForm(initialForm);
      return;
    }
    setSubmitting(true);
    try {
      const { website_url, company_name, phone_number, ...requiredPayload } = form;
      const payload: ContactSubmitRequest = {
        ...requiredPayload,
        ...(company_name?.trim() ? { company_name: company_name.trim() } : {}),
        ...(phone_number?.trim() ? { phone_number: phone_number.trim() } : {}),
      };
      await contactService.submit(locale, payload);
      setSubmitSuccess(t("successMessage"));
      setForm(initialForm);
    } catch (err) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
        if (err.errors) {
          const next: Record<string, string> = {};
          for (const [k, v] of Object.entries(err.errors)) {
            next[k] = Array.isArray(v) ? v[0] : String(v);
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

  return (
    <Box
      component="main"
      sx={{
        bgcolor: WHITE,
        overflowX: "hidden",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root, & .MuiButton-root, & .MuiInputBase-root, & .MuiInputLabel-root": {
          fontFamily: "var(--fontFamily)",
        },
      }}>
      <PageHero label={t("heroLabel")} title={t("pageTitle")} subtitle={t("pageDescription")} variant="center" />

      <FullWidthLayout sx={{ py: { xs: 5, md: 7 }, bgcolor: SOFT }}>
        <Container maxWidth={false} sx={{ maxWidth: 1100, px: { xs: 2.5, md: 4 } }}>
          <Grid container spacing={{ xs: 3, md: 5 }}>
            <Grid size={{ xs: 12, md: 5 }}>
              <Typography sx={{ color: INK, fontWeight: 800, fontSize: { xs: 22, md: 26 }, mb: 1.5, lineHeight: 1.35 }}>
                {t("waysToReachUs")}
              </Typography>
              <Typography sx={{ color: MUTED, fontSize: 15, lineHeight: 1.85, mb: 3 }}>{t("pageBody")}</Typography>

              {channels.map((channel, i) => (
                <Box
                  key={channel.label}
                  component={channel.href ? "a" : "div"}
                  href={channel.href ?? undefined}
                  target={channel.href?.startsWith("http") ? "_blank" : undefined}
                  rel={channel.href?.startsWith("http") ? "noopener noreferrer" : undefined}
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 2,
                    p: 2,
                    mb: 1.5,
                    borderRadius: 2.5,
                    bgcolor: WHITE,
                    border: `1px solid ${BORDER}`,
                    textDecoration: "none",
                    color: "inherit",
                    "&:hover": channel.href ? { borderColor: YELLOW } : undefined,
                  }}>
                  <Box
                    sx={{
                      width: 40,
                      height: 40,
                      borderRadius: "50%",
                      bgcolor: i % 2 ? "rgba(8,61,61,0.08)" : "rgba(242,201,76,0.2)",
                      display: "grid",
                      placeItems: "center",
                      flexShrink: 0,
                    }}>
                    {React.createElement(channel.icon, { sx: { fontSize: "1.15rem", color: TEAL } })}
                  </Box>
                  <Box sx={{ minWidth: 0 }}>
                    <Typography sx={{ fontSize: 12, fontWeight: 700, color: MUTED, mb: 0.35 }}>{channel.label}</Typography>
                    <Typography sx={{ fontWeight: 700, fontSize: 14, color: INK, wordBreak: "break-word" }}>
                      {channel.value}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Grid>

            <Grid size={{ xs: 12, md: 7 }}>
              <Box
                component="form"
                onSubmit={handleSubmit}
                noValidate
                dir={isRtl ? "rtl" : "ltr"}
                sx={{
                  position: "relative",
                  p: { xs: 2.5, sm: 3.5 },
                  borderRadius: 3,
                  bgcolor: WHITE,
                  border: `1px solid ${BORDER}`,
                }}>
                <Typography sx={{ color: INK, fontWeight: 800, fontSize: 18, mb: 2.5 }}>{t("sendMessageEyebrow")}</Typography>
                {submitSuccess && (
                  <Alert severity="success" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setSubmitSuccess(null)}>
                    {submitSuccess}
                  </Alert>
                )}
                {submitError && (
                  <Alert severity="error" sx={{ mb: 2, borderRadius: 2 }} onClose={() => setSubmitError(null)}>
                    {submitError}
                  </Alert>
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
                <Grid container spacing={2}>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      id="contact-name"
                      name="name"
                      placeholder={`${t("fields.name")} *`}
                      fullWidth
                      required
                      autoComplete="name"
                      value={form.name}
                      onChange={handleChange("name")}
                      error={!!fieldErrors.name}
                      helperText={fieldErrors.name}
                      sx={fieldSx}
                      slotProps={{
                        htmlInput: { dir: isRtl ? "rtl" : "ltr", "aria-label": t("fields.name") },
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12, sm: 6 }}>
                    <TextField
                      id="contact-email"
                      name="email"
                      placeholder={`${t("fields.email")} *`}
                      type="email"
                      fullWidth
                      required
                      autoComplete="email"
                      value={form.email}
                      onChange={handleChange("email")}
                      error={!!fieldErrors.email}
                      helperText={fieldErrors.email}
                      sx={fieldSx}
                      slotProps={{
                        htmlInput: {
                          dir: "ltr",
                          style: { textAlign: isRtl ? "right" : "left" },
                          "aria-label": t("fields.email"),
                        },
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <TextField
                      id="contact-message"
                      name="body"
                      placeholder={`${t("fields.message")} *`}
                      multiline
                      rows={5}
                      fullWidth
                      required
                      value={form.body}
                      onChange={handleChange("body")}
                      error={!!fieldErrors.body}
                      helperText={fieldErrors.body}
                      sx={fieldSx}
                      slotProps={{
                        htmlInput: { dir: isRtl ? "rtl" : "ltr", "aria-label": t("fields.message") },
                      }}
                    />
                  </Grid>
                  <Grid size={{ xs: 12 }}>
                    <Button
                      type="submit"
                      variant="contained"
                      size="large"
                      fullWidth
                      disabled={submitting}
                      disableElevation
                      endIcon={
                        <SendIcon
                          sx={{
                            fontSize: "1.1rem",
                            transform: isRtl ? "scaleX(-1)" : "none",
                          }}
                        />
                      }
                      sx={{ ...primaryButtonSx, py: 1.5 }}>
                      {submitting ? t("sending") : t("sendMessage")}
                    </Button>
                  </Grid>
                </Grid>
              </Box>
            </Grid>
          </Grid>
        </Container>
      </FullWidthLayout>
    </Box>
  );
}
