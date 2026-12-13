"use client";

import * as React from "react";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import FormControl from "@mui/material/FormControl";
import TextField from "@mui/material/TextField";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Link } from "@/i18n/routing";
import AuthLayout from "../AuthLayout";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api-client";
import authService from "@/services/auth.service";
import LoginIcon from "@mui/icons-material/Login";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import { emailValidation, getFieldError } from "@/utils/validation";
import { GREEN, BORDER, CREAM, radii, SOFT, WHITE } from "@/components/website/GerdaloUI";

const fieldSx = {
  "& .MuiInputBase-root": {
    border: `1px solid ${BORDER}`,
    backgroundColor: SOFT,
    borderRadius: radii.md,
  },
  "& .MuiInputBase-root::before": {
    border: "none",
  },
  "& .MuiInputBase-root:hover::before": {
    border: "none",
  },
  "& .MuiInputBase-root:hover:hover:not(.Mui-disabled, .Mui-error)::before": {
    border: "none",
  },
  "& .MuiFilledInput-root": {
    bgcolor: SOFT,
    "&:hover": { bgcolor: CREAM },
    "&.Mui-focused": { bgcolor: WHITE },
  },
  "& .MuiInputBase-input": {
    textAlign: "start",
    direction: "rtl",
    py: { xs: 1.6, sm: 2 },
  },
  "& .MuiFormHelperText-root": {
    textAlign: "start",
  },
} as const;

const submitButtonSx = {
  textTransform: "none" as const,
  borderRadius: radii.pill,
  fontWeight: 700,
  fontSize: { xs: 15, sm: 16 },
  padding: { xs: "12px 20px", sm: "12px 24px" },
  color: "#fff !important",
  boxShadow: "none",
  width: "100%",
  minHeight: 48,
  position: "relative" as const,
  bgcolor: GREEN,
  gap: 1,
  "&:hover": { bgcolor: "var(--gerdalo-green-hover)", boxShadow: "none" },
  "&.Mui-disabled": {
    backgroundColor: "#ccc",
    color: "#666 !important",
    cursor: "not-allowed",
  },
};

const SignInForm: React.FC = () => {
  const t = useTranslations("common.auth");
  const tValidation = useTranslations("common.validation");
  const searchParams = useSearchParams();
  const { login } = useAuth();

  const [formData, setFormData] = React.useState({
    email: "",
    password: "",
  });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [loading, setLoading] = React.useState(false);
  const [generalError, setGeneralError] = React.useState("");
  const [emailNotVerified, setEmailNotVerified] = React.useState(false);
  const [resendLoading, setResendLoading] = React.useState(false);
  const [resendSuccess, setResendSuccess] = React.useState(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear error for this field when user starts typing
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: "" }));
    }
    if (generalError) {
      setGeneralError("");
    }
    if (emailNotVerified) {
      setEmailNotVerified(false);
      setResendSuccess(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError("");
    setEmailNotVerified(false);
    setResendSuccess(false);

    const emailError = emailValidation(formData.email, tValidation);
    if (emailError) {
      setErrors((prev) => ({ ...prev, email: emailError }));
      return;
    }

    setLoading(true);
    try {
      const redirect = searchParams.get("redirect") ?? undefined;
      await login(formData, { redirect });
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.code === "EMAIL_NOT_VERIFIED") {
          setEmailNotVerified(true);
          setGeneralError(error.message);
        } else {
          setGeneralError(error.message);
          if (error.errors) {
            const formFields = ["email", "password"];
            const fieldErrors: Record<string, string> = {};
            for (const key of formFields) {
              const val = (error.errors as Record<string, unknown>)[key];
              if (val != null) {
                fieldErrors[key] = Array.isArray(val) ? String(val[0]) : String(val);
              }
            }
            if (Object.keys(fieldErrors).length > 0) {
              setErrors(fieldErrors);
            }
          }
        }
      } else {
        setGeneralError(t("errors.unexpected"));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setResendLoading(true);
    setResendSuccess(false);
    setGeneralError("");

    try {
      await authService.resendVerificationEmail(formData.email);
      setResendSuccess(true);
      setEmailNotVerified(false);
      setGeneralError("");
    } catch (error) {
      if (error instanceof ApiError) {
        setGeneralError(error.message);
      } else {
        setGeneralError(t("signIn.verification.resendError"));
      }
      setResendSuccess(false);
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <AuthLayout
      imageSrc="/images/sign-in.webp"
      imageAlt={t("signIn.imageAlt")}
      title={t("signIn.title")}
      className="auth-main-wrapper sign-in-area">
      <Box component="form" onSubmit={handleSubmit}>
        <Box mb="15px">
          <FormControl fullWidth>
            <Typography
              component="label"
              sx={{
                fontWeight: 600,
                fontSize: 13,
                mb: 1,
                display: "block",
                color: "text.primary",
              }}>
              {t("fields.email")}
            </Typography>

            <TextField
              placeholder={t("signUp.placeholders.email")}
              variant="filled"
              hiddenLabel
              id="email"
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              error={!!errors.email}
              helperText={getFieldError(errors, "email")}
              disabled={loading}
              required
              inputProps={{ dir: "rtl", "aria-label": t("fields.email") }}
              sx={fieldSx}
            />
          </FormControl>
        </Box>

        <Box mb="15px">
          <FormControl fullWidth>
            <Typography
              component="label"
              sx={{
                fontWeight: 600,
                fontSize: 13,
                mb: 1,
                display: "block",
                color: "text.primary",
              }}>
              {t("fields.password")}
            </Typography>

            <TextField
              placeholder={t("signUp.placeholders.password")}
              variant="filled"
              hiddenLabel
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              error={!!errors.password}
              helperText={getFieldError(errors, "password")}
              disabled={loading}
              required
              inputProps={{ dir: "rtl", "aria-label": t("fields.password") }}
              sx={fieldSx}
            />
          </FormControl>
        </Box>

        <Box mb={{ xs: 2.5, md: "20px" }} sx={{ textAlign: { xs: "center", md: "start" } }}>
          <Link
            href={`/authentication/forgot-password/`}
            className="text-primary"
            style={{
              fontWeight: 600,
              fontSize: 14,
            }}>
            {t("signIn.forgotPasswordLink")}
          </Link>
        </Box>

        <Box mb="20px">
          <Button
            type="submit"
            variant="contained"
            disabled={loading}
            startIcon={loading ? undefined : <LoginIcon sx={{ fontSize: "1.25rem" }} />}
            sx={submitButtonSx}>
            <Box
              sx={{
                visibility: loading ? "hidden" : "visible",
                height: 24,
                display: "inline-flex",
                alignItems: "center",
              }}
              aria-hidden={loading}>
              {t("signIn.button")}
            </Box>
            {loading ? (
              <CircularProgress
                size={24}
                sx={{
                  color: "#fff",
                  position: "absolute",
                }}
              />
            ) : null}
          </Button>
        </Box>

        {generalError && (
          <Box mb="15px">
            <Alert severity="error">{generalError}</Alert>
          </Box>
        )}

        {emailNotVerified && (
          <Box mb="15px">
            <Alert severity="warning" sx={{ mb: 2 }}>
              <Typography sx={{ mb: 1 }}>
                {t("signIn.verification.notVerified")}
              </Typography>
              <Button
                variant="contained"
                size="small"
                disabled={resendLoading}
                onClick={handleResendVerification}
                startIcon={resendLoading ? undefined : <EmailOutlinedIcon sx={{ fontSize: "18px" }} />}
                sx={{
                  textTransform: "capitalize",
                  borderRadius: "6px",
                  fontWeight: "500",
                  fontSize: "14px",
                  padding: "6px 16px",
                  color: "#fff !important",
                  boxShadow: "none",
                  "&.Mui-disabled": {
                    backgroundColor: "#ccc",
                    color: "#666 !important",
                  },
                }}>
                {resendLoading ? (
                  <CircularProgress size={16} sx={{ color: "#fff" }} />
                ) : (
                  t("signIn.verification.resend")
                )}
              </Button>
            </Alert>
          </Box>
        )}

        {resendSuccess && (
          <Box mb="15px">
            <Alert severity="success">
              {t("signIn.verification.resendSuccess")}
            </Alert>
          </Box>
        )}
      </Box>
    </AuthLayout>
  );
};

export default SignInForm;
