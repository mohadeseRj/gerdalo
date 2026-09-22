"use client";

import * as React from "react";
import { useLocale } from "next-intl";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import FormControl from "@mui/material/FormControl";
import TextField from "@mui/material/TextField";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import { Link } from "@/i18n/routing";
import { useTranslations } from "use-intl";
import RefreshIcon from "@mui/icons-material/Refresh";
import AuthLayout from "../AuthLayout";
import authService from "@/services/auth.service";
import { ApiError } from "@/lib/api-client";
import { emailValidation } from "@/utils/validation";
import { BORDER, SOFT } from "@/components/website/GerdaloUI";

const ForgotPasswordForm: React.FC = () => {
  const t = useTranslations("common.auth");
  const tValidation = useTranslations("common.validation");
  const locale = useLocale();
  const [email, setEmail] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [success, setSuccess] = React.useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const emailError = emailValidation(email, tValidation);
    if (emailError) {
      setError(emailError);
      return;
    }

    setSuccess(false);
    setLoading(true);
    try {
      const response = await authService.forgotPassword({ email }, locale);

      if (response.success) {
        setSuccess(true);
        setEmail(""); // Clear the form
      } else {
        setError(response.message || t("forgotPassword.error"));
      }
    } catch (err: any) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError(t("errors.unexpected"));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      imageSrc="/images/forgot-password.webp"
      imageAlt={t("forgotPassword.imageAlt")}
      title={t("forgotPassword.title")}
      description={t("forgotPassword.description")}>
      <Box component="form" onSubmit={handleSubmit} sx={{ mt: -1 }}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {t("forgotPassword.success")}
          </Alert>
        )}

        <Box mb="25px" sx={{ mt: 0 }}>
          <FormControl fullWidth sx={{ mt: 0 }}>
            <Typography
              component="label"
              sx={{
                fontWeight: "500",
                fontSize: "14px",
                mb: "6px",
                display: "block",
              }}
              className="text-black">
              {t("fields.email")}
            </Typography>

            <TextField
              placeholder={t("signUp.placeholders.email")}
              variant="filled"
              id="email"
              name="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading || success}
              sx={{
                "& .MuiInputBase-root": {
                  border: `1px solid ${BORDER}`,
                  backgroundColor: SOFT,
                  borderRadius: "7px",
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
              }}
            />
          </FormControl>
        </Box>

        <Box mb="20px">
          <Button
            type="submit"
            variant="contained"
            disabled={loading || success}
            startIcon={loading || success ? undefined : <RefreshIcon sx={{ fontSize: "1.25rem" }} />}
            sx={{
              textTransform: "none",
              borderRadius: "999px",
              fontWeight: 700,
              fontSize: { xs: 15, sm: 16 },
              padding: { xs: "12px 20px", sm: "12px 24px" },
              color: "#fff !important",
              boxShadow: "none",
              width: "100%",
              minHeight: 48,
            }}>
            {loading ? (
              <CircularProgress size={20} sx={{ color: "#fff" }} />
            ) : (
              t("forgotPassword.button")
            )}
          </Button>
        </Box>

        <Typography>
          {t.rich("forgotPassword.backToSignIn", {
            link: (chunks): any => (
              <Link href={`/authentication/sign-in/`} className="text-primary">
                {Array.isArray(chunks) && chunks.map((chunk: any, index: number) => <span key={index} dangerouslySetInnerHTML={{ __html: chunk }} />)}
              </Link>
            ),
          })}
        </Typography>
      </Box>
    </AuthLayout>
  );
};

export default ForgotPasswordForm;
