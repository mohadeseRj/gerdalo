"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { Alert, Box, Button, FormControlLabel, Switch, MenuItem, Stack, TextField, Typography } from "@mui/material";
import { Link } from '@/i18n/routing';
import { useTranslations } from "next-intl";
import RichTextEditor from "@/components/common/RichTextEditor";
import { PanelForm } from "@/components/panel/PanelForm";
import PanelLanguageTabs from "@/components/panel/PanelLanguageTabs";
import { PanelFeedback } from "@/components/panel/PanelList";
import { usePanelUnsaved } from "@/components/panel/usePanelUnsaved";
import apiClient, { ApiError } from "@/lib/api-client";
import { firstErrorLocale, fromDateInput, localDateInput, translationEdits, type CatalogTranslation, type Translations } from "@/lib/catalog-publication-form";
import { designerEndpoint, type DesignerLanguage, type DesignerProfile } from "@/services/designerService";

type Props = {
  initial: DesignerProfile;
  languages: DesignerLanguage[];
  admin?: { endpoint: string; canPublish: boolean };
  onSaved?: (profile: DesignerProfile) => void;
  onDirtyChange?: (dirty: boolean) => void;
};

export default function DesignerProfileForm({ initial, languages, admin, onSaved, onDirtyChange }: Props) {
  const t = useTranslations("designer");
  const studio = useTranslations("studio");
  const id = useId();
  const [baseline, setBaseline] = useState(initial);
  const [translations, setTranslations] = useState(initial.translations);
  const [phone, setPhone] = useState(initial.phone ?? "");
  const [selected, setSelected] = useState(languages[0]?.code);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [fields, setFields] = useState<Record<string, string[]>>({});
  const [links, setLinks] = useState(initial.links ?? []);
  const [guide, setGuide] = useState(!!initial.guide_consent);
  const dirty = guide !== !!baseline.guide_consent || JSON.stringify(links) !== JSON.stringify(baseline.links ?? []) || JSON.stringify(translations) !== JSON.stringify(baseline.translations) || phone !== (baseline.phone ?? "");
  useEffect(() => { onDirtyChange?.(dirty); }, [dirty, onDirtyChange]);
  const reset = usePanelUnsaved(dirty, () => {
    setTranslations(baseline.translations);
    setLinks(baseline.links ?? []);
    setGuide(!!baseline.guide_consent);
    setPhone(baseline.phone ?? "");
    setFields({});
    setError("");
    setSaved(false);
  }, t("unsaved"));

  function change(code: string, patch: CatalogTranslation) {
    setSaved(false);
    setTranslations(previous => ({
      ...previous,
      [code]: admin ? translationEdits(previous[code] ?? {}, patch) : { ...previous[code], ...patch },
    }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setSaved(false);
    setError("");
    setFields({});
    setBusy(true);
    const changed: Translations = {};
    for (const { code } of languages) {
      const current = translations[code];
      if (!current) continue;
      if (admin) {
        if (JSON.stringify(current) !== JSON.stringify(baseline.translations[code])) changed[code] = current;
      } else {
        changed[code] = { name: current.name ?? null, description: current.description ?? null };
      }
    }

    try {
      const { data } = await apiClient<{ data: DesignerProfile }>(admin?.endpoint ?? designerEndpoint + "/profile", {
        requiresAuth: true, method: "PUT", disable401Redirect: !admin,
        body: JSON.stringify({ version: baseline.version, translations: changed, ...(!admin && { phone: phone || null, links: links.filter(Boolean), guide_consent: guide }) }),
      });
      setBaseline(data);
      setLinks(data.links ?? []);
      setGuide(!!data.guide_consent);
      setTranslations(data.translations);
      setPhone(data.phone ?? "");
      setSaved(true);
      onSaved?.(data);
    } catch (failure) {
      if (failure instanceof ApiError && failure.errors) {
        setFields(failure.errors);
        const locale = firstErrorLocale(failure.errors, languages.map(language => language.code));
        if (locale) setSelected(locale);
        setError(t("invalidTranslation"));
      } else {
        setError(t(failure instanceof ApiError && failure.status === 409 ? "conflict" : "error"));
      }
    } finally {
      setBusy(false);
    }
  }

  const currentLanguage = languages.find(language => language.code === selected);
  const row = selected ? translations[selected] ?? {} : {};
  const prefix = `translations.${selected}.`;
  const required = !admin && selected === "fa";
  return (
    <PanelForm method="post" onSubmit={submit} busy={busy}>
      <Typography component="h2" variant="h6">{t("profile")}</Typography>
      <PanelFeedback error={error} />
      {saved && <Alert severity="success">{t("saved")}</Alert>}
      {!admin && baseline.published_slug && <Button component={Link} href={"/designers/" + encodeURIComponent(baseline.published_slug) + "/"}>{t("viewMyPage")}</Button>}
      {!admin && baseline.review && <Alert severity={baseline.review === "pending" ? "info" : "warning"}>
        {studio(baseline.review === "pending" ? "profilePending" : "profileChanges")} {baseline.reason}
      </Alert>}
      {!admin && <Typography color="text.secondary">{studio("publicationNotice")}</Typography>}
      <PanelLanguageTabs id={id} active={selected ?? false} label={t("profileLanguages")}
        languages={languages} onChange={setSelected} />
      {currentLanguage && (
        <Stack spacing={2} id={`${id}-panel-${selected}`} role="tabpanel"
          aria-labelledby={`${id}-tab-${selected}`} lang={selected} dir={currentLanguage.direction}>
          <TextField id={`${id}-name`} name={prefix + "name"} label={t("name")} required={required}
            value={row.name ?? ""} onChange={event => change(currentLanguage.code, { name: event.target.value })} disabled={busy}
            slotProps={{ htmlInput: { maxLength: admin ? 255 : 30 } }} error={!!fields[prefix + "name"] || !!fields.artist} helperText={fields[prefix + "name"] && t("invalidField")} />
          {admin && (
            <TextField id={`${id}-slug`} name={prefix + "slug"} label={t("slug")}
              value={row.slug ?? ""} onChange={event => change(currentLanguage.code, { slug: event.target.value })} disabled={busy}
              error={!!fields[prefix + "slug"]} helperText={fields[prefix + "slug"] && t("invalidField")} />
          )}
          <Box>
            <Typography id={`${id}-biography-label`}>{t("about")}{required && " *"}</Typography>
            <RichTextEditor key={selected} value={row.description ?? ""} disabled={busy} minHeight={140} outlined
              textOnly immediateUpdates required={required} labelledBy={`${id}-biography-label`}
              describedBy={fields[prefix + "description"] ? `${id}-biography-error` : undefined}
              onChange={description => change(currentLanguage.code, { description })} />
            {fields[prefix + "description"] && <Typography color="error" id={`${id}-biography-error`}>{t("invalidField")}</Typography>}
          </Box>
          {admin ? (
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField select id={`${id}-publication`} label={t("publication")} value={row.status ?? "draft"}
                disabled={busy || !admin.canPublish} onChange={event => change(currentLanguage.code, { status: event.target.value === "published" ? "published" : "draft" })}>
                <MenuItem value="draft">{t("draft")}</MenuItem>
                <MenuItem value="published">{t("published")}</MenuItem>
              </TextField>
              <TextField id={`${id}-date`} type="datetime-local" label={t("publishDate")} value={localDateInput(row.published_at)}
                disabled={busy || !admin.canPublish} slotProps={{ inputLabel: { shrink: true } }}
                error={!!fields[prefix + "published_at"]} helperText={fields[prefix + "published_at"] && t("invalidField")}
                onChange={event => change(currentLanguage.code, { published_at: fromDateInput(event.target.value) })} />
            </Stack>
          ) : <Typography variant="caption">{t(row.status === "published" ? "published" : "draft")}</Typography>}
        </Stack>
      )}
      {!admin && <>
        {[0, 1, 2].map(index => <TextField key={index} label={studio("profileLink") + " " + (index + 1)}
          type="url" value={links[index] ?? ""} disabled={busy} slotProps={{ htmlInput: { dir: "ltr", maxLength: 500 } }}
          onChange={event => {
            const next = [...links];
            next[index] = event.target.value;
            setLinks(next);
            setSaved(false);
          }} />)}
        <FormControlLabel label={studio("guideConsent")} control={<Switch checked={guide} disabled={busy}
          onChange={event => { setGuide(event.target.checked); setSaved(false); }} />} />
      </>}
      {!admin && <TextField id={`${id}-phone`} name="phone" label={t("phone")} type="tel" value={phone}
        disabled={busy} slotProps={{ htmlInput: { dir: "ltr" } }} error={!!fields.phone}
        helperText={fields.phone && t("invalidField")} onChange={event => { setPhone(event.target.value); setSaved(false); }} />}
      <Stack direction="row" spacing={2}>
        <Button type="submit" variant="contained" loading={busy} disabled={!dirty}>{t("save")}</Button>
        <Button onClick={reset} disabled={busy || !dirty}>{t("reset")}</Button>
      </Stack>
    </PanelForm>
  );
}
