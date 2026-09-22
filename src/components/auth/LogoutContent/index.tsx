"use client";

import * as React from "react";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";
import { useTranslations, useLocale } from "next-intl";
import { Link } from "@/i18n/routing";
import RefreshIcon from "@mui/icons-material/Refresh";
import AuthLayout from "../AuthLayout";
import { useAuth } from "@/contexts/AuthContext";
import authService from "@/services/auth.service";
import Avatar from '@mui/material/Avatar';
const LogoutContent: React.FC = () => {
  const t = useTranslations("common.auth");
  const locale = useLocale();
  const { user } = useAuth();
  const [loading, setLoading] = React.useState(false);
  const [loggedOut, setLoggedOut] = React.useState(false);
  const [displayUser, setDisplayUser] = React.useState(user);

  React.useEffect(() => {
    // Store user info before logout
    if (user) {
      setDisplayUser(user);
    }

    // Auto-logout when component mounts
    const performLogout = async () => {
      setLoading(true);
      try {
        // Call logout API
        await authService.logout(locale);
        setLoggedOut(true);
      } catch (error) {
        console.error("Logout error:", error);
        setLoggedOut(true);
      } finally {
        setLoading(false);
      }
    };

    performLogout();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Only run once on mount

  return (
    <AuthLayout imageSrc="/images/logout.webp" imageAlt={t("logout.imageAlt")} title={t("logout.title")}>
      <Box
        sx={{
          display: "flex",
          alignItems: "center",
          gap: "15px",
          mb: "20px",
        }}>

        <Avatar
          src={displayUser?.avatar?.url ?? undefined}
          alt={displayUser?.full_name}
          sx={{
            width: { xs: "35px", sm: "42px" },
            height: { xs: "35px", sm: "42px" },

          }}
        />

        <Typography
          component="span"
          className="text-black"
          sx={{
            fontWeight: "600",
            display: "block",
          }}>
          {displayUser?.full_name || t("logout.userFallback")}
        </Typography>
      </Box>

      {loading ? (
        <Box sx={{ display: "flex", justifyContent: "center", py: 2 }}>
          <CircularProgress />
        </Box>
      ) : loggedOut ? (
        <Link href={`/authentication/sign-in/`}>
          <Button
            type="submit"
            variant="contained"
            startIcon={<RefreshIcon sx={{ fontSize: "1.25rem" }} />}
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
            {t("logout.buttonText")}
          </Button>
        </Link>
      ) : null}
    </AuthLayout>
  );
};

export default LogoutContent;
