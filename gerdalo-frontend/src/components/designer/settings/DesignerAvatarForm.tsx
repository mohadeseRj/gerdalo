"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import { PanelForm } from "@/components/panel/PanelForm";
import { Alert, Avatar, Button, Stack, TextField, Typography } from "@mui/material";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { usePanelUnsaved } from "@/components/panel/usePanelUnsaved";
import apiClient, { ApiError } from "@/lib/api-client";
import type { DesignerAvatar } from "@/services/designerService";

export default function DesignerAvatarForm({ initial }: { initial: DesignerAvatar | null }) {
  const t = useTranslations("designer");
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const router = useRouter();
  const [avatar, setAvatar] = useState(initial);
  const [hasFile, setHasFile] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [invalidFile, setInvalidFile] = useState(false);
  const reset = usePanelUnsaved(hasFile, () => {
    form.current?.reset();
    setHasFile(false);
    setInvalidFile(false);
    setError("");
  }, t("unsaved"));

  async function save(method: "POST" | "DELETE", body?: FormData) {
    setBusy(true);
    setSaved(false);
    setError("");
    setInvalidFile(false);
    try {
      const { data } = await apiClient<{ data: { avatar: DesignerAvatar } | null }>("/fa/v1/users/avatar", {
        method, body, requiresAuth: true, disable401Redirect: true,
      });
      setAvatar(data?.avatar ?? null);
      router.refresh();
      form.current?.reset();
      setHasFile(false);
      setSaved(true);
    } catch (failure) {
      if (failure instanceof ApiError && (failure.errors?.avatar || failure.status === 413)) setInvalidFile(true);
      else setError(t("error"));
    } finally {
      setBusy(false);
    }
  }

  function upload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy && hasFile) void save("POST", new FormData(event.currentTarget));
  }

  return (
    <PanelForm method="post" ref={form} onSubmit={upload} busy={busy}>
      <Typography component="h2" variant="h6">{t("avatar")}</Typography>
      {error && <Alert severity="error">{error}</Alert>}
      {saved && <Alert severity="success">{t("saved")}</Alert>}
      <Avatar src={avatar?.url ?? undefined} alt={t("avatar")} sx={{ width: 72, height: 72 }} />
      <TextField id={id} name="avatar" label={t("avatar")} type="file" disabled={busy}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: { accept: "image/jpeg,image/png,image/gif,image/webp" } }}
        error={invalidFile} helperText={t("avatarHelp")}
        onChange={event => {
          setHasFile(Boolean((event.target as HTMLInputElement).files?.length));
          setSaved(false);
          setInvalidFile(false);
        }} />
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button type="submit" variant="contained" loading={busy} disabled={!hasFile}>{t("uploadAvatar")}</Button>
        {hasFile && <Button onClick={reset} disabled={busy}>{t("reset")}</Button>}
        {avatar && !hasFile && <Button onClick={() => void save("DELETE")} disabled={busy}>{t("removeAvatar")}</Button>}
      </Stack>
    </PanelForm>
  );
}
