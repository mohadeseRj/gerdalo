'use client';

import { Alert, Button, Dialog, DialogActions, DialogContent, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { Link } from '@/i18n/routing';
import type { Design } from '@/services/designPackService';
import DesignContactForm from './DesignContactForm';

/**
 * The design step shown next to the order status, with "complete contact details" while they are
 * missing (D-11, F-284). Closing the form changes nothing about the order.
 */
export default function DesignStep({ order, design, onSaved }: { order: number; design: Design; onSaved: () => void }) {
  const t = useTranslations('common.designPacks');
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  if (!design.open) return null;

  return <Stack gap={1} alignItems="flex-start">
    <Typography variant="body2" fontWeight={700}>{t(`stages.${design.stage}`)}</Typography>
    {design.stage !== 'contact' && <Typography variant="body2" color="text.secondary">{t(`stageHints.${design.stage}`)}</Typography>}
    {saved && <Alert severity="success">{t('saved')}</Alert>}
    {design.stage === 'approved' && <Button component={Link} href="/studio/designs/" size="small" variant="text">{t('seePrivate')}</Button>}
    {design.stage === 'contact' && <Button size="small" variant="contained" onClick={() => setOpen(true)}>{t('completeContact')}</Button>}
    <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
      <DialogContent>
        <DesignContactForm order={order} design={design} onSaved={() => { setOpen(false); setSaved(true); onSaved(); }} />
      </DialogContent>
      <DialogActions><Button variant="text" onClick={() => setOpen(false)}>{t('close')}</Button></DialogActions>
    </Dialog>
  </Stack>;
}
