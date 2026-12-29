'use client';

import { Alert, FormControlLabel, Switch, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { studioJobs } from '@/services/designJobService';

/** "I take custom work" (F-359): off means no new job is referred; open ones go on. */
export default function AcceptsToggle({ accepts }: { accepts?: boolean }) {
  const t = useTranslations('studio.customJobs');
  const locale = useLocale();
  const [value, setValue] = useState(accepts);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<'loadError' | 'actionError'>();

  useEffect(() => {
    if (accepts !== undefined) return;
    const controller = new AbortController();
    studioJobs.list(locale, 1, controller.signal).then(data => setValue(data.accepts))
      .catch(() => { if (!controller.signal.aborted) setFailed('loadError'); });
    return () => controller.abort();
  }, [locale, accepts]);

  async function change(next: boolean) {
    setBusy(true);
    setFailed(undefined);
    try {
      await studioJobs.send(locale, 'custom-work', { accepts: next }, 'PUT');
      setValue(next);
    } catch { setFailed('actionError'); } finally { setBusy(false); }
  }

  return <div>
    <FormControlLabel label={t('accepts')} control={<Switch checked={!!value} disabled={busy || value === undefined} onChange={(_, next) => void change(next)} />} />
    <Typography variant="body2" color="text.secondary">{t('acceptsHint')}</Typography>
    {failed && <Alert severity="error">{t(failed)}</Alert>}
  </div>;
}
