"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import { useRouter } from "@/lib/router";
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
import { BORDER, SOFT } from "@/components/website/GerdaloUI";

const ResetPasswordForm: React.FC = () => {
  const t = useTranslations("common.auth");
  const locale = useLocale();
  const router = useRouter();
  const searchParams = useSearchParams();

  const [formData, setFormData] = React.useState({
    password: "",
    password_confirmation: "",
  });
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [success, setSuccess] = React.useState(false);

  // Get token and email from URL params
  const token = searchParams.get("token") || "";
  const email = searchParams.get("email") || "";

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    // Clear field error when user starts typing
    if (fieldErrors[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: "" }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setLoading(true);

    // Validate token and email
    if (!token || !email) {
      setError(t("resetPassword.invalidLink"));
      setLoading(false);
      return;
    }

    try {
      const response = await authService.resetPassword(
        {
          email,
          token,
          password: formData.password,
          password_confirmation: formData.password_confirmation,
        },
        locale,
      );

      if (response.success) {
        setSuccess(true);
        // Redirect to sign-in after 2 seconds
        setTimeout(() => {
          router.push("/authentication/sign-in/");
        }, 2000);
      } else {
        setError(response.message || t("resetPassword.error"));
      }
    } catch (err: any) {
      if (err instanceof ApiError) {
        if (err.errors) {
          setFieldErrors(err.errors as any);
        } else {
          setError(err.message);
        }
      } else {
        setError(t("errors.unexpected"));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      imageSrc="/images/reset-password.webp"
      imageAlt={t("resetPassword.imageAlt")}
      title={t("resetPassword.title")}
      description={t("resetPassword.description")}>
      <Box component="form" onSubmit={handleSubmit}>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }}>
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 2 }}>
            {t("resetPassword.success")}
          </Alert>
        )}

        <Box mb="15px">
          <FormControl fullWidth>
            <Typography
              component="label"
              sx={{
                fontWeight: "500",
                fontSize: "14px",
                mb: "10px",
                display: "block",
              }}
              className="text-black">
              {t("fields.newPassword")}
            </Typography>

            <TextField
              placeholder={t("fields.newPassword")}
              variant="filled"
              type="password"
              id="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
              disabled={loading || success}
              error={!!fieldErrors.password}
              helperText={fieldErrors.password}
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

        <Box mb="15px">
          <FormControl fullWidth>
            <Typography
              component="label"
              sx={{
                fontWeight: "500",
                fontSize: "14px",
                mb: "10px",
                display: "block",
              }}
              className="text-black">
              {t("fields.confirmPassword")}
            </Typography>

            <TextField
              placeholder={t("fields.confirmPassword")}
              variant="filled"
              type="password"
              id="password_confirmation"
              name="password_confirmation"
              value={formData.password_confirmation}
              onChange={handleChange}
              required
              disabled={loading || success}
              error={!!fieldErrors.password_confirmation}
              helperText={fieldErrors.password_confirmation}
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

        <Box my="25px">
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
              t("resetPassword.button")
            )}
          </Button>
        </Box>

        <Typography>
          {t.rich("resetPassword.backToSignIn", {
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

export default ResetPasswordForm;
