"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { PanelForm } from "@/components/panel/PanelForm";
import { Alert, Button, Stack, TextField, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import { usePanelUnsaved } from "@/components/panel/usePanelUnsaved";
import { ApiError } from "@/lib/api-client";
import authService from "@/services/auth.service";
import type { ChangePasswordRequest } from "@/types/auth";

const fields = ["current_password", "password", "password_confirmation", "code"] as const;

export default function DesignerPasswordForm() {
  const t = useTranslations("designer");
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState<"send" | "change">();
  const [error, setError] = useState("");
  const [invalid, setInvalid] = useState<Record<string, string[]>>({});
  const [notice, setNotice] = useState("");
  const reset = usePanelUnsaved(dirty, () => {
    form.current?.reset();
    setDirty(false);
    setError("");
    setInvalid({});
  }, t("unsaved"));

  async function sendCode() {
    setBusy("send");
    setError("");
    setNotice("");
    try {
      await authService.requestPasswordChangeCode("fa");
      setNotice(t("codeSent"));
    } catch (failure) {
      setError(t(failure instanceof ApiError && failure.status === 429 ? "tooMany" : "error"));
    } finally {
      setBusy(undefined);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget)) as unknown as ChangePasswordRequest;
    setBusy("change");
    setInvalid({});
    setNotice("");
    setError("");
    try {
      await authService.changePassword("fa", body);
      form.current?.reset();
      setDirty(false);
      setNotice(t("saved"));
    } catch (failure) {
      if (failure instanceof ApiError && failure.errors) setInvalid(failure.errors);
      else setError(t(failure instanceof ApiError && failure.code === "INVALID_OR_EXPIRED_CODE" ? "invalidCode" : "error"));
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <PanelForm method="post" ref={form} onSubmit={submit}
      onChange={event => setDirty([...new FormData(event.currentTarget).values()].some(Boolean))} busy={!!busy}>
      <Typography component="h2" variant="h6">{t("changePassword")}</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {notice && <Alert severity="success">{notice}</Alert>}
      {fields.map(field => (
        <TextField key={field} id={`${id}-${field}`} name={field} label={t(field === "password" ? "newPassword" : field)}
          required type={field === "code" ? "text" : "password"} disabled={!!busy}
          autoComplete={field === "code" ? "one-time-code" : field === "current_password" ? "current-password" : "new-password"}
          slotProps={field === "code" ? { htmlInput: { inputMode: "numeric", pattern: "[0-9]{5}", maxLength: 5, dir: "ltr" } } : undefined}
          error={!!invalid[field]} helperText={invalid[field] ? t("invalidField") : field === "password" ? t("passwordHelp") : undefined} />
      ))}
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button onClick={sendCode} loading={busy === "send"} disabled={!!busy}>{t("sendCode")}</Button>
        <Button type="submit" variant="contained" loading={busy === "change"} disabled={!!busy}>{t("changePassword")}</Button>
        <Button onClick={reset} disabled={!!busy || !dirty}>{t("reset")}</Button>
      </Stack>
    </PanelForm>
  );
}
