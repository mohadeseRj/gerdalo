"use client";

import { useState, type FormEvent } from "react";
import { Alert, Button, Checkbox, FormControlLabel, Paper, Stack, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import apiClient, { ApiError } from "@/lib/api-client";
import { designerEndpoint, getDesignerTerms, type DesignerTerms } from "@/services/designerService";

export default function DesignerTermsForm({ initial }: { initial: DesignerTerms }) {
  const t = useTranslations("designer");
  const [terms, setTerms] = useState(initial);
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!terms.current || !checked) return;
    setBusy(true);
    setError("");
    try {
      const { data } = await apiClient<{ data: DesignerTerms }>(designerEndpoint + "/terms", {
        method: "POST", body: JSON.stringify({ version: terms.current.version, accepted: checked }),
        requiresAuth: true, disable401Redirect: true,
      });
      setTerms(data);
    } catch (failure) {
      setError(t("error"));
      if (failure instanceof ApiError && failure.errors?.version) {
        try {
          setTerms(await getDesignerTerms());
          setChecked(false);
          setError(t("termsChanged"));
        } catch {
          setError(t("error"));
        }
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Paper sx={{ p: { xs: 2, sm: 4 } }}>
      <Stack component="form" spacing={2} onSubmit={submit} aria-busy={busy}>
        <Typography variant="h4" component="h1">{t("terms")}</Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {!terms.current ? <Alert severity="warning">{t("noTerms")}</Alert> : (
          <>
            <Typography>{t("termsVersion", { version: terms.current.version })}</Typography>
            <Typography sx={{ whiteSpace: "pre-wrap" }}>{terms.current.body}</Typography>
            {terms.accepted ? <Alert severity="success">{t("accepted")}</Alert> : (
              <>
                <FormControlLabel label={t("acceptTerms")}
                  control={<Checkbox checked={checked} disabled={busy} onChange={(event) => setChecked(event.target.checked)} />} />
                <Button type="submit" variant="contained" loading={busy} disabled={!checked} sx={{ alignSelf: "start" }}>
                  {t("saveAcceptance")}
                </Button>
              </>
            )}
          </>
        )}
      </Stack>
    </Paper>
  );
}
