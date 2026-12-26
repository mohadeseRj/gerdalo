"use client";

import * as React from "react";
import Button from "@mui/material/Button";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import TextField from "@mui/material/TextField";
import Alert from "@mui/material/Alert";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";

import AuthLayout from "../AuthLayout";
import { useAuth } from "@/contexts/AuthContext";
import { apiClient, ApiError } from "@/lib/api-client";
import { submitOnce } from "@/lib/submit-once";
import { normalizeNumber } from "@/lib/marketplace-format";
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
  const t = useTranslations("common.auth.panel");
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [values, setValues] = React.useState({ phone: "", password: "", code: "" });
  const [requested, setRequested] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [submit] = React.useState(submitOnce);

  async function send(verify: boolean) {
    setLoading(true);
    setError("");
    const phone = normalizeNumber(values.phone);
    try {
      if (verify) {
        await login({ phone, password: values.password, panelCode: normalizeNumber(values.code) },
          { redirect: searchParams.get("redirect") ?? undefined });
      } else {
        await apiClient("/fa/v1/auth/panel/login", {
          method: "POST", body: JSON.stringify({ phone, password: values.password }), disable401Redirect: true,
        });
        setRequested(true);
        setValues(current => ({ ...current, code: "" }));
      }
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status !== 0 ? failure.message : t("error"));
    } finally {
      setLoading(false);
    }
  }

  return <AuthLayout imageSrc="/images/sign-in.webp" imageAlt={t("title")} title={t("title")}
    className="auth-main-wrapper sign-in-area">
    <Box component="form" onSubmit={event => {
      event.preventDefault();
      void submit(() => send(requested));
    }}>
      {(["phone", "password", ...(requested ? ["code" as const] : [])] as const).map(field =>
        <TextField key={field} fullWidth required label={t(field)} value={values[field]} sx={{ ...fieldSx, mb: 2 }}
          type={field === "password" ? "password" : "text"} disabled={loading}
          autoComplete={field === "code" ? "one-time-code" : field === "password" ? "current-password" : "tel"}
          slotProps={{ htmlInput: { dir: "ltr", inputMode: field === "password" ? "text" : "numeric" } }}
          onChange={event => {
            setValues({ ...values, [field]: event.target.value });
            if (field !== "code") setRequested(false);
            setError("");
          }} />)}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Button type="submit" variant="contained" loading={loading} sx={submitButtonSx}>
        {t(requested ? "login" : "send")}
      </Button>
      {requested && <Button disabled={loading} onClick={() => submit(() => send(false))}>{t("resend")}</Button>}
    </Box>
  </AuthLayout>;
};

export default SignInForm;
