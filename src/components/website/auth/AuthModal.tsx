"use client";

import React, { useEffect, useState } from "react";
import Dialog from "@mui/material/Dialog";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Fade from "@mui/material/Fade";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme } from "@mui/material/styles";
import CloseIcon from "@mui/icons-material/Close";
import { useTranslations } from "next-intl";
import {
  BORDER,
  CREAM,
  INK,
  MUTED,
  primaryButtonSx,
  radii,
  SOFT,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";
import { useAuthModal, type AuthModalRole } from "@/contexts/AuthModalContext";
import { useAuth } from "@/contexts/AuthContext";
import { ApiError } from "@/lib/api-client";
import { getFieldError, phoneValidation, requiredValidation } from "@/utils/validation";

const fieldSx = {
  "& .MuiInputBase-root": {
    border: `1px solid ${BORDER}`,
    backgroundColor: SOFT,
    borderRadius: radii.md,
    overflow: "hidden",
  },
  "& .MuiFilledInput-root": {
    bgcolor: SOFT,
    overflow: "hidden",
    borderRadius: radii.md,
    "&:hover": { bgcolor: CREAM },
    "&.Mui-focused": { bgcolor: WHITE },
    "&::before, &::after": { display: "none" },
  },
  "& .MuiInputBase-input": {
    textAlign: "start",
    py: 1.5,
  },
  "& .MuiInputBase-input:-webkit-autofill, & .MuiInputBase-input:-webkit-autofill:hover, & .MuiInputBase-input:-webkit-autofill:focus, & .MuiInputBase-input:-webkit-autofill:active":
    {
      WebkitBoxShadow: `0 0 0 1000px ${SOFT} inset`,
      WebkitTextFillColor: INK,
      caretColor: INK,
      transition: "background-color 99999s ease-in-out 0s",
    },
  "& .MuiFormHelperText-root": {
    textAlign: "start",
    mx: 0,
    mt: 0.75,
  },
} as const;

function normalizePhone(value: string) {
  return value.replace(/[^\d+]/g, "");
}

export default function AuthModal() {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down("sm"));
  const t = useTranslations("common.auth");
  const tValidation = useTranslations("common.validation");
  const { open, role, view, redirect, closeAuthModal, setRole, setView } = useAuthModal();
  const { login, register } = useAuth();

  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirmation, setPasswordConfirmation] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState("");
  const [loading, setLoading] = useState(false);
  const [registerSuccess, setRegisterSuccess] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPhone("");
    setPassword("");
    setPasswordConfirmation("");
    setFirstName("");
    setLastName("");
    setErrors({});
    setGeneralError("");
    setLoading(false);
    setRegisterSuccess(false);
  }, [open, role]);

  const title =
    view === "login"
      ? t("modal.loginTitle")
      : view === "register"
        ? t("modal.registerTitle")
        : t("modal.forgotTitle");

  const handleRoleChange = (next: AuthModalRole) => {
    setRole(next);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError("");

    const normalized = normalizePhone(phone);
    const phoneError =
      requiredValidation(normalized, tValidation) || phoneValidation(normalized, tValidation);
    const passwordError = requiredValidation(password, tValidation);
    if (phoneError || passwordError) {
      setErrors({
        ...(phoneError ? { phone: phoneError } : {}),
        ...(passwordError ? { password: passwordError } : {}),
      });
      return;
    }

    setLoading(true);
    try {
      await login({ phone: normalized, password }, { redirect });
      closeAuthModal();
    } catch (error) {
      if (error instanceof ApiError) {
        setGeneralError(error.message);
        if (error.errors) {
          const fieldErrors: Record<string, string> = {};
          for (const key of ["phone", "password"]) {
            const val = (error.errors as Record<string, unknown>)[key];
            if (val != null) {
              fieldErrors[key] = Array.isArray(val) ? String(val[0]) : String(val);
            }
          }
          if (Object.keys(fieldErrors).length) setErrors(fieldErrors);
        }
      } else {
        setGeneralError(t("errors.unexpected"));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    setGeneralError("");
    setRegisterSuccess(false);

    const normalized = normalizePhone(phone);
    const nextErrors: Record<string, string> = {};
    const firstErr = requiredValidation(firstName, tValidation);
    const lastErr = requiredValidation(lastName, tValidation);
    const phoneErr =
      requiredValidation(normalized, tValidation) || phoneValidation(normalized, tValidation);
    const passErr = requiredValidation(password, tValidation);
    if (firstErr) nextErrors.first_name = firstErr;
    if (lastErr) nextErrors.last_name = lastErr;
    if (phoneErr) nextErrors.phone = phoneErr;
    if (passErr) nextErrors.password = passErr;
    if (password.length > 0 && password.length < 8) {
      nextErrors.password = tValidation("minLength", { minLength: 8 });
    }
    if (password !== passwordConfirmation) {
      nextErrors.password_confirmation = t("modal.passwordMismatch");
    }
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setLoading(true);
    try {
      await register({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
        phone: normalized,
        password,
        password_confirmation: passwordConfirmation,
        type: role,
      });
      setRegisterSuccess(true);
      setView("login");
    } catch (error) {
      if (error instanceof ApiError) {
        setGeneralError(error.message);
        if (error.errors) {
          const fieldErrors: Record<string, string> = {};
          for (const key of [
            "first_name",
            "last_name",
            "phone",
            "password",
            "password_confirmation",
            "type",
          ]) {
            const val = (error.errors as Record<string, unknown>)[key];
            if (val != null) {
              fieldErrors[key] = Array.isArray(val) ? String(val[0]) : String(val);
            }
          }
          if (Object.keys(fieldErrors).length) setErrors(fieldErrors);
        }
      } else {
        setGeneralError(t("errors.unexpected"));
      }
    } finally {
      setLoading(false);
    }
  };

  const linkButtonSx = {
    textTransform: "none" as const,
    fontWeight: 700,
    fontSize: 13.5,
    color: INK,
    p: 0,
    minWidth: 0,
    "&:hover": { bgcolor: "transparent", textDecoration: "underline" },
  };

  return (
    <Dialog
      open={open}
      onClose={closeAuthModal}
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
          aria-label={t("modal.close")}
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
            letterSpacing: "-0.02em",
            pe: 4,
          }}>
          {title}
        </Typography>

        <Box
          role="tablist"
          aria-label={t("modal.roleTabs")}
          sx={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            p: 0.5,
            mb: 2.5,
            borderRadius: radii.pill,
            bgcolor: SOFT,
            border: `1px solid ${BORDER}`,
            position: "relative",
          }}>
          {(["customer", "designer"] as AuthModalRole[]).map((item) => {
            const active = role === item;
            return (
              <Box
                key={item}
                component="button"
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleRoleChange(item)}
                sx={{
                  position: "relative",
                  zIndex: 1,
                  border: 0,
                  cursor: "pointer",
                  fontFamily: "inherit",
                  fontWeight: 700,
                  fontSize: 13.5,
                  py: 1.1,
                  borderRadius: radii.pill,
                  color: active ? INK : MUTED,
                  bgcolor: active ? YELLOW : "transparent",
                  borderWidth: active ? 1 : 0,
                  borderStyle: "solid",
                  borderColor: active ? "var(--yellow-600)" : "transparent",
                  transition: "background 0.18s ease, color 0.18s ease, box-shadow 0.18s ease",
                  boxShadow: active ? "0 1px 0 rgba(0,0,0,0.04)" : "none",
                }}>
                {item === "customer" ? t("modal.roles.customer") : t("modal.roles.designer")}
              </Box>
            );
          })}
        </Box>

        {registerSuccess ? (
          <Alert severity="success" sx={{ mb: 2 }}>
            {t("modal.registerSuccess")}
          </Alert>
        ) : null}

        {generalError ? (
          <Alert severity="error" sx={{ mb: 2 }}>
            {generalError}
          </Alert>
        ) : null}

        {view === "forgot" ? (
          <Box component="form" onSubmit={(e) => e.preventDefault()}>
            <Typography sx={{ color: MUTED, fontSize: 14, mb: 2, textAlign: "center", lineHeight: 1.7 }}>
              {t("modal.forgotDescription")}
            </Typography>
            <TextField
              fullWidth
              variant="filled"
              hiddenLabel
              placeholder={t("modal.phonePlaceholder")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              sx={{
                ...fieldSx,
                mb: 2,
                "& .MuiInputBase-input": { ...fieldSx["& .MuiInputBase-input"], direction: "rtl" },
              }}
              InputProps={{ disableUnderline: true }}
              inputProps={{ inputMode: "tel", dir: "rtl", "aria-label": t("fields.phone") }}
            />
            <Button
              fullWidth
              disabled
              variant="contained"
              sx={{
                ...primaryButtonSx,
                width: "100%",
                "&.Mui-disabled": {
                  bgcolor: "color-mix(in srgb, var(--yellow-500) 35%, #ddd)",
                  color: MUTED,
                  borderColor: BORDER,
                },
              }}>
              {t("modal.sendOtp")}
            </Button>
            <Alert severity="warning" sx={{ mt: 2 }}>
              {t("modal.smsNotConnected")}
            </Alert>
            <Box sx={{ mt: 2.5, textAlign: "center" }}>
              <Button type="button" onClick={() => setView("login")} sx={linkButtonSx}>
                {t("modal.backToLogin")}
              </Button>
            </Box>
          </Box>
        ) : null}

        {view === "login" ? (
          <Box component="form" onSubmit={handleLogin}>
            <Typography component="label" sx={{ fontWeight: 600, fontSize: 13, mb: 1, display: "block" }}>
              {t("fields.phone")}
            </Typography>
            <TextField
              fullWidth
              variant="filled"
              hiddenLabel
              placeholder={t("modal.phonePlaceholder")}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              error={!!errors.phone}
              helperText={getFieldError(errors, "phone")}
              disabled={loading}
              sx={{
                ...fieldSx,
                mb: 2,
                "& .MuiInputBase-input": { ...fieldSx["& .MuiInputBase-input"], direction: "rtl" },
              }}
              InputProps={{ disableUnderline: true }}
              inputProps={{ inputMode: "tel", dir: "rtl", "aria-label": t("fields.phone") }}
            />
            <Typography component="label" sx={{ fontWeight: 600, fontSize: 13, mb: 1, display: "block" }}>
              {t("fields.password")}
            </Typography>
            <TextField
              fullWidth
              variant="filled"
              hiddenLabel
              type="password"
              placeholder={t("signUp.placeholders.password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              error={!!errors.password}
              helperText={getFieldError(errors, "password")}
              disabled={loading}
              sx={{ ...fieldSx, mb: 1 }}
              InputProps={{ disableUnderline: true }}
              inputProps={{ "aria-label": t("fields.password") }}
            />
            <Box sx={{ textAlign: "start", mb: 2.5 }}>
              <Button type="button" onClick={() => setView("forgot")} sx={linkButtonSx}>
                {t("signIn.forgotPasswordLink")}
              </Button>
            </Box>
            <Button
              type="submit"
              fullWidth
              variant="contained"
              disabled={loading}
              sx={{ ...primaryButtonSx, width: "100%", minHeight: 48, position: "relative" }}>
              <Box sx={{ visibility: loading ? "hidden" : "visible" }}>{t("signIn.button")}</Box>
              {loading ? (
                <CircularProgress size={22} sx={{ color: INK, position: "absolute" }} />
              ) : null}
            </Button>
            <Box
              sx={{
                mt: 2.5,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 0.75,
              }}>
              <Typography component="span" sx={{ color: MUTED, fontSize: 13.5 }}>
                {t("modal.noAccount")}
              </Typography>
              <Button type="button" onClick={() => setView("register")} sx={linkButtonSx}>
                {t("signUp.button")}
              </Button>
            </Box>
          </Box>
        ) : null}

        {view === "register" ? (
          <Box>
            <Alert severity="warning" sx={{ mb: 2.5, textAlign: "center" }}>
              {t("modal.registerDisabled")}
            </Alert>
            <Button
              type="button"
              fullWidth
              variant="contained"
              disabled
              sx={{
                ...primaryButtonSx,
                width: "100%",
                minHeight: 48,
                "&.Mui-disabled": {
                  bgcolor: "color-mix(in srgb, var(--yellow-500) 35%, #ddd)",
                  color: MUTED,
                  borderColor: BORDER,
                },
              }}>
              {t("signUp.button")}
            </Button>
            <Box
              sx={{
                mt: 2.5,
                display: "flex",
                justifyContent: "center",
                alignItems: "center",
                flexWrap: "wrap",
                gap: 0.75,
              }}>
              <Typography component="span" sx={{ color: MUTED, fontSize: 13.5 }}>
                {t("modal.hasAccount")}
              </Typography>
              <Button type="button" onClick={() => setView("login")} sx={linkButtonSx}>
                {t("signIn.button")}
              </Button>
            </Box>
          </Box>
        ) : null}
      </Box>
    </Dialog>
  );
}
