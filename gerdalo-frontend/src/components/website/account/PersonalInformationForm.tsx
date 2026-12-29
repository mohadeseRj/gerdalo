"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Box, Button, MenuItem, Paper, Stack, TextField, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { JalaliDatePicker } from "@/components/common/JalaliDatePicker";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "@/i18n/routing";
import { identitySavedEvent } from "@/components/website/account/MarketplaceProfile";
import apiClient, { ApiError } from "@/lib/api-client";
import { nationalIdDigits } from "@/lib/marketplace-format";

const identityFields = ["first_name", "last_name", "national_id"] as const;
const genders = ["female", "male"] as const;
type Profile = Record<(typeof identityFields)[number] | "birth_date" | "gender" | "contact_email" | "display_name", string | null>
  & { identity_locked: boolean };

export default function PersonalInformationForm() {
  const t = useTranslations("common.marketplaceProfile");
  const locale = useLocale();
  const { user, loading, refreshUser, logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const userId = user?.id;
  const endpoint = `/${locale}/v1/account/profile`;
  const [profile, setProfile] = useState<Profile>();
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"saved" | "error">();
  const [errors, setErrors] = useState<Record<string, string[]>>();

  useEffect(() => {
    setProfile(undefined);
    setLoadError(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    apiClient<{ data: Profile }>(endpoint, { requiresAuth: true, signal: abort.signal, cache: "no-store", disable401Redirect: true })
      .then(({ data }) => { if (!abort.signal.aborted) setProfile(data); })
      .catch(() => { if (!abort.signal.aborted) setLoadError(true); });
    return () => abort.abort();
  }, [endpoint, userId, loading, retry]);

  function change(field: keyof Profile, value: string) {
    setProfile((current) => current && { ...current, [field]: value });
    setStatus(undefined);
    setErrors((current) => current && { ...current, [field]: [] });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || saving) return;
    setSaving(true);
    setStatus(undefined);
    setErrors(undefined);
    try {
      const { data } = await apiClient<{ data: Profile }>(endpoint, {
        method: "PUT", requiresAuth: true, body: JSON.stringify(profile), disable401Redirect: true,
      });
      setProfile(data);
      setStatus("saved");
      void refreshUser();
      window.dispatchEvent(new Event(identitySavedEvent));
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) setErrors(error.errors);
      else setStatus("error");
    } finally {
      setSaving(false);
    }
  }

  const fieldError = (field: keyof Profile) => errors?.[field]?.length ? t(`fieldErrors.${field}`) : undefined;
  const missing = profile ? [...identityFields, "birth_date", "gender", "contact_email"] as const : [];
  const remaining = missing.filter(field => !profile?.[field]).map(field => t("fields." + field));

  async function logoutAll() {
    if (!window.confirm(t("confirmAll"))) return;
    setLeaving(true);
    try {
      await apiClient(`/${locale}/v1/account/logout-all`, { method: "POST", requiresAuth: true, disable401Redirect: true });
      await logout();
    } catch {
      setStatus("error");
      setLeaving(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <Typography component="h1" variant="h5" fontWeight={800}>{t("personalInformation")}</Typography>
        {loadError ? (
          <Alert severity="error" action={<Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>{t("error")}</Alert>
        ) : profile ? (
          <Stack component="form" onSubmit={save} spacing={2.5}>
            {!!remaining.length && <Alert severity="info">{t("remaining", { fields: remaining.join(locale === "fa" ? "، " : ", ") })}</Alert>}
            {profile.identity_locked && <Alert severity="info">{t("locked")}</Alert>}
            {status && <Alert severity={status === "saved" ? "success" : "error"}>{t(status)}</Alert>}
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "repeat(2, minmax(0, 1fr))" } }}>
              {identityFields.map((field) => (
                <TextField key={field} name={field} label={t(`fields.${field}`)} value={profile[field] ?? ""}
                  disabled={saving || profile.identity_locked} onChange={(event) => change(field, field === "national_id" ? nationalIdDigits(event.target.value) : event.target.value)}
                  error={!!fieldError(field)} helperText={fieldError(field)}
                  autoComplete={field === "first_name" ? "given-name" : field === "last_name" ? "family-name" : "off"}
                  slotProps={{ htmlInput: field === "national_id" ? { dir: "ltr", inputMode: "numeric" } : { maxLength: 100 } }} />
              ))}
              <TextField name="display_name" label={t("fields.display_name")} value={profile.display_name ?? ""}
                placeholder={profile.first_name ?? ""} disabled={saving} onChange={event => change("display_name", event.target.value)}
                error={!!fieldError("display_name")} helperText={fieldError("display_name")} />
              <TextField label={t("phone")} value={user?.phone ?? ""} disabled slotProps={{ htmlInput: { dir: "ltr" } }} />
              {locale === "fa" ? (
                <JalaliDatePicker label={t("fields.birth_date")} value={profile.birth_date ?? ""} size="medium"
                  disabled={saving} onChange={(value) => change("birth_date", value)}
                  error={!!fieldError("birth_date")} helperText={fieldError("birth_date")} />
              ) : (
                <TextField type="date" name="birth_date" label={t("fields.birth_date")} value={profile.birth_date ?? ""}
                  disabled={saving} onChange={(event) => change("birth_date", event.target.value)}
                  error={!!fieldError("birth_date")} helperText={fieldError("birth_date")} slotProps={{ inputLabel: { shrink: true } }} />
              )}
              <TextField select name="gender" label={t("fields.gender")} value={profile.gender ?? ""}
                disabled={saving} onChange={(event) => change("gender", event.target.value)}
                error={!!fieldError("gender")} helperText={fieldError("gender")}>
                <MenuItem value="">{t("unspecifiedGender")}</MenuItem>
                {genders.map((gender) => <MenuItem key={gender} value={gender}>{t(`genders.${gender}`)}</MenuItem>)}
              </TextField>
              <TextField type="email" name="contact_email" label={t("fields.contact_email")} value={profile.contact_email ?? ""}
                autoComplete="email" disabled={saving} onChange={(event) => change("contact_email", event.target.value)}
                error={!!fieldError("contact_email")} helperText={fieldError("contact_email") ?? t("contactEmailHint")}
                slotProps={{ htmlInput: { dir: "ltr", maxLength: 190 } }} />
            </Box>
            <Button type="submit" variant="contained" loading={saving} sx={{ alignSelf: "flex-start" }}>{t("save")}</Button>
            <Button component={Link} href="/contact/">{t("contact")}</Button>
            <Button color="error" loading={leaving} onClick={logoutAll}>{t("logoutAll")}</Button>
          </Stack>
        ) : loading || userId ? <Typography role="status">{t("loading")}</Typography> : null}
      </Stack>
    </Paper>
  );
}
