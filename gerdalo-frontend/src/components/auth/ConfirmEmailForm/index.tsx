"use client";

import * as React from "react";
import { useSearchParams } from "next/navigation";
import { useLocale } from "next-intl";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";
import Alert from "@mui/material/Alert";
import { Link } from "@/i18n/routing";
import { useTranslations } from "use-intl";
import LoginIcon from "@mui/icons-material/Login";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import AuthLayout from "../AuthLayout";
import authService from "@/services/auth.service";
import { MARKETPLACE_SIGN_IN_PATH, SIGN_IN_PATH } from "@/lib/redirects";

const ConfirmEmailForm: React.FC = () => {
  const t = useTranslations("common.auth");
  const searchParams = useSearchParams();
  const signInPath = searchParams.get("account") === "designer" ? MARKETPLACE_SIGN_IN_PATH : SIGN_IN_PATH;
  const locale = useLocale();
  const [loading, setLoading] = React.useState(true);
  const [verified, setVerified] = React.useState(false);
  const [error, setError] = React.useState("");

  React.useEffect(() => {
    const verifyEmail = async () => {
      try {
        // Get the token from query params
        const token = searchParams.get("token");

        if (!token) {
          setError(t("confirmEmail.invalidLink"));
          setLoading(false);
          return;
        }

        // Call the verification API with the token
        const response = await authService.verifyEmail(token, locale);

        if (response.success) {
          setVerified(true);
          setError(""); // Clear any previous errors
        } else {
          setError(response.message || t("confirmEmail.failed"));
          setVerified(false); // Ensure verified is false on error
        }
      } catch (err: any) {
        console.error("Email verification error:", err);
        setError(err.message || t("confirmEmail.error"));
        setVerified(false); // Ensure verified is false on error
      } finally {
        setLoading(false);
      }
    };

    verifyEmail();
  }, [searchParams, locale]);

  const getTitle = () => {
    if (loading) return t("confirmEmail.verifying");
    if (error) return t("confirmEmail.failed");
    if (verified) return t("confirmEmail.title");
    return t("confirmEmail.verification");
  };

  const getDescription = () => {
    if (loading) return t("confirmEmail.verifyingDescription");
    if (error) return t("confirmEmail.failedDescription");
    if (verified) return t("confirmEmail.description");
    return t("confirmEmail.verifyingDescription");
  };

  return (
    <AuthLayout
      imageSrc="/images/confirm-email.webp"
      imageAlt={t("confirmEmail.imageAlt")}
      title={getTitle()}
      description={getDescription()}>
      <Box>
        {loading ? (
          <Box sx={{ display: "flex", justifyContent: "center", py: 4 }}>
            <CircularProgress />
          </Box>
        ) : error ? (
          <>
            <Alert severity="error" sx={{ mb: 3 }}>
              {error}
            </Alert>
            <Link href={signInPath + "/"}>
              <Button
                variant="contained"
                startIcon={<LoginIcon sx={{ fontSize: "1.25rem" }} />}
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
                {t("confirmEmail.backToSignIn")}
              </Button>
            </Link>
          </>
        ) : verified && !error ? (
          <>
            <Box mb="30px">
              <Box
                className="logo bg-white text-success rounded-circle"
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  width: "120px",
                  height: "120px",
                }}>
                <CheckCircleOutlinedIcon sx={{ fontSize: "55px", color: "success.main" }} />
              </Box>

              <Typography
                component="span"
                sx={{
                  display: "block",
                  fontWeight: "500",
                  fontSize: "16px",
                  mt: "20px",
                }}
                className="text-black">
                {t.rich("confirmEmail.emailVerified", {
                  success: (chunks): any => (
                    <span className="text-success">
                      {Array.isArray(chunks) &&
                        chunks.map((chunk: any, index: number) => <span key={index} dangerouslySetInnerHTML={{ __html: chunk }} />)}
                    </span>
                  ),
                })}
              </Typography>
            </Box>

            <Link href={signInPath + "/"}>
              <Button
                type="submit"
                variant="contained"
                startIcon={<LoginIcon sx={{ fontSize: "1.25rem" }} />}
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
                {t("confirmEmail.buttonText")}
              </Button>
            </Link>
          </>
        ) : null}
      </Box>
    </AuthLayout>
  );
};

export default ConfirmEmailForm;
