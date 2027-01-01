'use client';
import { useEffect, useState } from 'react';
import { Alert, Button, LinearProgress, Stack, Typography } from '@mui/material';
import WorkForm from '@/components/designer/works/WorkForm';
import { call, queue } from '@/services/studioWorks';
import { useTranslations } from "next-intl";

export default function Page() {
  const panelText = useTranslations("panel.queue_newPage");
  const [terms, setTerms] = useState<{ version: number; body: string }>();
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    call<typeof terms>(queue + '/brand/terms').then(setTerms).catch(() => setError(true));
  }, []);
  if (ready) return <WorkForm brand />;
  return <Stack gap={2}>
    <Typography variant="h5">{panelText("createBrandDesign")}</Typography>
    {error && <Alert severity="error">{panelText("alert")}</Alert>}
    {!terms && !error && <LinearProgress />}
    {terms && <>
      <Typography sx={{ whiteSpace: 'pre-wrap' }}>{terms.body}</Typography>
      <Button disabled={busy} variant="contained" onClick={async () => {
        setBusy(true);
        try {
          await call(queue + '/brand/activate', { version: terms.version, accept: true });
          setReady(true);
        } catch { setError(true); } finally { setBusy(false); }
      }}>{panelText("button")} {terms.version} {panelText("button2")}</Button>
    </>}
  </Stack>;
}
