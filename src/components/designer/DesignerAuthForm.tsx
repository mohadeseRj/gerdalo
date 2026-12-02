"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Container, Paper, Stack, TextField, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import apiClient, { ApiError } from "@/lib/api-client";
import { DESIGNER_REGISTER_PATH, DESIGNER_SIGN_IN_PATH, STUDIO_BASE } from "@/lib/redirects";
import authService from "@/services/auth.service";
import { designerEndpoint, type DesignerLogin } from "@/services/designerService";

type AccountStatus = Extract<DesignerLogin, { code: "DESIGNER_ACCOUNT_STATUS" }>["data"];
const loginFields = ["email", "password"] as const;
const registerFields = ["first_name", "last_name", ...loginFields, "password_confirmation"] as const;

export default function DesignerAuthForm({ register = false }: { register?: boolean }) {
  const t = useTranslations("designer");
  const [busy, setBusy] = useState(false);
  const [registered, setRegistered] = useState(false);
  const [status, setStatus] = useState<AccountStatus>();
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const fields = register ? registerFields : loginFields;
  const title = register ? t("register") : t("signIn");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setFieldErrors({});
    setError("");
    setBusy(true);
    try {
      const result = await apiClient<DesignerLogin>(designerEndpoint + (register ? "/auth/register" : "/auth/login"), {
        method: "POST", body: JSON.stringify(body), disable401Redirect: true,
      });
      if (register) {
        setRegistered(true);
      } else if ("status" in result.data) {
        setStatus(result.data);
      } else if ("access_token" in result.data) {
        authService.setToken(result.data.access_token, result.data.expires_in_minutes);
        authService.setUser(result.data.user);
        window.location.assign(STUDIO_BASE);
      }
    } catch (failure) {
      if (failure instanceof ApiError && failure.errors) {
        setFieldErrors(Object.fromEntries(Object.keys(failure.errors).map(field => [
          field, field === "email" && register ? t("invalidEmailRegistration") : t("invalidField"),
        ])));
      } else {
        setError(t(failure instanceof ApiError && failure.status === 401 ? "invalidLogin"
          : failure instanceof ApiError && failure.status === 429 ? "tooMany" : "error"));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Container component="main" maxWidth="sm" sx={{ py: 6 }}>
      <Paper sx={{ p: { xs: 2, sm: 4 } }}>
        <Stack spacing={2}>
          <Typography component="h1" variant="h4">{status ? t("status") : title}</Typography>
          {status ? (
            <Stack spacing={2} role="status">
              <Alert severity={status.status === "rejected" || status.status === "disabled" ? "warning" : "info"}>
                {t(`statusMessages.${status.status}`)}
              </Alert>
              {status.reason && <Typography>{t("reason")} — {status.reason}</Typography>}
              {!status.email_verified && <Typography>{t("verifyEmail")}</Typography>}
              <Button onClick={() => setStatus(undefined)}>{t("signIn")}</Button>
            </Stack>
          ) : registered ? (
            <Alert severity="success">{t("registered")}</Alert>
          ) : (
            <Stack component="form" method="post" onSubmit={submit} spacing={2} aria-busy={busy}>
              {error && <Alert severity="error">{error}</Alert>}
              {fields.map((field) => {
                const isPassword = field.startsWith("password");
                return (
                  <TextField key={field} id={`designer-${field}`} name={field} required label={t(field)}
                    disabled={busy} type={isPassword ? "password" : field === "email" ? "email" : "text"}
                    autoComplete={isPassword ? (register ? "new-password" : "current-password") : field === "email" ? "email" : field === "first_name" ? "given-name" : "family-name"}
                    error={!!fieldErrors[field]} helperText={fieldErrors[field] ?? (register && field === "password" ? t("passwordHelp") : undefined)} />
                );
              })}
              <Button type="submit" variant="contained" loading={busy}>{title}</Button>
            </Stack>
          )}
          {!status && (
            <Stack direction="row" spacing={2} flexWrap="wrap">
              <Button href={(register ? DESIGNER_SIGN_IN_PATH : DESIGNER_REGISTER_PATH) + "/"}>
                {t(register ? "signIn" : "register")}
              </Button>
            </Stack>
          )}
        </Stack>
      </Paper>
    </Container>
  );
}
