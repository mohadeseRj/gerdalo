"use client";

import React, { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Alert from "@mui/material/Alert";
import Fade from "@mui/material/Fade";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/Close";
import { useLocale, useTranslations } from "next-intl";
import {
  CREAM,
  INK,
  MUTED,
  radii,
  softShadow,
  WHITE,
} from "@/components/website/GerdaloUI";
import { useAuthModal } from "@/contexts/AuthModalContext";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api-client";
import { Link } from "@/i18n/routing";
import { buildSignInUrl } from "@/lib/redirects";
import authService from "@/services/auth.service";

function normalizeDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String(digit.charCodeAt(0) & 15));
}

export default function AuthModal() {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const locale = useLocale();
  const t = useTranslations("common.auth.modal");
  const { open, redirect, closeAuthModal } = useAuthModal();
  const { login } = useAuth();

  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [fieldError, setFieldError] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPhone("");
    setCode("");
    setCodeSent(false);
    setFieldError("");
    setErrorMessage("");
  }, [open]);

  async function submit(action: "send" | "verify") {
    const mobile = normalizeDigits(phone).replace(/[\s()-]+/g, "");
    const otp = normalizeDigits(code).trim();
    setFieldError("");
    setErrorMessage("");

    if (!/^(?:\+98|0098|98|0)?9[0-9]{9}$/.test(mobile)) {
      setFieldError(t("invalidPhone"));
      return;
    }
    if (action === "verify" && !/^[0-9]{6}$/.test(otp)) {
      setFieldError(t("invalidCode"));
      return;
    }

    setLoading(true);
    try {
      if (action === "send") {
        await authService.requestLoginCode(mobile, locale);
        setCode("");
        setCodeSent(true);
      } else {
        await login({ phone: mobile, otp }, { redirect });
        closeAuthModal();
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 429) {
        setErrorMessage(t("tooManyAttempts"));
      } else if (error instanceof ApiError && error.status === 422) {
        setFieldError(t(action === "verify" ? "invalidCode" : "invalidPhone"));
      } else {
        setErrorMessage(t(action === "send" ? "sendFailed" : "verifyFailed"));
      }
    } finally {
      setLoading(false);
    }
  }


  return (
    <Dialog
      open={open}
      onClose={loading ? undefined : closeAuthModal}
      fullScreen={fullScreen}
      maxWidth="xs"
      fullWidth
      TransitionComponent={Fade}
      transitionDuration={220}
      slotProps={{
        backdrop: {
          sx: {
            bgcolor: "rgba(25, 28, 24, 0.45)",
            backdropFilter: "blur(6px)",
          },
        },
      }}
      PaperProps={{
        sx: {
          m: { xs: 0, sm: 2 },
          borderRadius: { xs: 0, sm: radii.lg },
          boxShadow: softShadow,
          bgcolor: WHITE,
          backgroundImage: `linear-gradient(180deg, ${CREAM} 0%, ${WHITE} 42%)`,
          overflow: "hidden",
          display: "flex",
          flexDirection: "column",
          maxHeight: { xs: "100%", sm: "min(92vh, 720px)" },
        },
      }}
      aria-labelledby="auth-modal-title">
      <Box
        sx={{
          position: "relative",
          px: { xs: 2.5, sm: 3 },
          pt: { xs: 2.5, sm: 3 },
          pb: 3,
          overflowY: "auto",
          WebkitOverflowScrolling: "touch",
          flex: 1,
          minHeight: 0,
        }}>
        <IconButton
          onClick={closeAuthModal}
          disabled={loading}
          aria-label={t("close")}
          sx={{
            position: "absolute",
            top: 12,
            insetInlineEnd: 12,
            color: MUTED,
          }}>
          <CloseIcon fontSize="small" />
        </IconButton>

        <Typography
          id="auth-modal-title"
          component="h2"
          sx={{
            textAlign: "center",
            fontWeight: 800,
            fontSize: { xs: 20, sm: 22 },
            color: INK,
            mb: 2,
            mt: 0.5,
            pe: 4,
          }}>
          {t("loginTitle")}
        </Typography>

        {errorMessage && <Alert severity="error" sx={{ mb: 2 }}>{errorMessage}</Alert>}

        <Box component="form" onSubmit={(event) => {
          event.preventDefault();
          void submit(codeSent ? "verify" : "send");
        }}>
          {codeSent && (
            <Typography role="status" sx={{ mb: 2, color: MUTED }}>
              {t("codeSent", { phone })}
            </Typography>
          )}
          <TextField
            key={codeSent ? "otp" : "phone"}
            name={codeSent ? "otp" : "phone"}
            label={t(codeSent ? "codeLabel" : "phoneLabel")}
            type={codeSent ? "text" : "tel"}
            value={codeSent ? code : phone}
            onChange={(event) => {
              if (codeSent) setCode(event.target.value);
              else setPhone(event.target.value);
              setFieldError("");
            }}
            autoFocus
            autoComplete={codeSent ? "one-time-code" : "tel"}
            slotProps={{ htmlInput: { dir: "ltr", inputMode: codeSent ? "numeric" : "tel" } }}
            required
            fullWidth
            disabled={loading}
            error={!!fieldError}
            helperText={fieldError}
            sx={{ mb: 2 }}
          />
          <Button type="submit" fullWidth variant="contained" loading={loading} sx={{ minHeight: 48 }}>
            {t(codeSent ? "verifyCode" : "sendOtp")}
          </Button>
          {!codeSent && (
            <Button component={Link} href={buildSignInUrl(redirect)} disabled={loading} onClick={closeAuthModal} sx={{ mt: 1 }}>
              {t("emailSignIn")}
            </Button>
          )}
          {codeSent && (
            <Box sx={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", mt: 1 }}>
              <Button type="button" disabled={loading} onClick={() => {
                setCodeSent(false);
                setCode("");
                setFieldError("");
                setErrorMessage("");
              }}>
                {t("editPhone")}
              </Button>
              <Button type="button" disabled={loading} onClick={() => void submit("send")}>
                {t("resendCode")}
              </Button>
            </Box>
          )}
        </Box>

      </Box>
    </Dialog>
  );
}
