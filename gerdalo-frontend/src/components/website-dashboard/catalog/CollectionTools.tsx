'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Stack, TextField } from '@mui/material';
import { useTranslations } from 'next-intl';
import SortableProducts from '@/components/catalog/SortableProducts';
import { useAuth } from '@/contexts/AuthContext';
import { hasPermission } from '@/lib/permissions';
import { adminTaxonomyService, collectionSettings } from '@/services/adminTaxonomyService';

type Card = { id: number; name: string };

/** The designers' limit and the order of Gerdalo's public cards (F-409, F-446). */
export default function CollectionTools({ done }: { done: () => void }) {
  const t = useTranslations('taxonomyPanel');
  const { user } = useAuth();
  const [limit, setLimit] = useState('');
  const [saved, setSaved] = useState('');
  const [cards, setCards] = useState<Card[]>();
  const [ordering, setOrdering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ severity: 'success' | 'error'; text: string }>();

  useEffect(() => {
    collectionSettings.limit().then(({ data }) => { setLimit(String(data.limit)); setSaved(String(data.limit)); })
      .catch(() => setMessage({ severity: 'error', text: t('error') }));
  }, [t]);

  async function run(action: () => Promise<unknown>, success?: string) {
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
      if (success) setMessage({ severity: 'success', text: success });
    } catch {
      setMessage({ severity: 'error', text: t('error') });
    } finally {
      setBusy(false);
    }
  }

  async function openOrder() {
    setOrdering(true);
    setCards(undefined);
    await run(async () => {
      const rows: Card[] = [];
      for (let page = 1, last = 1; page <= last; page++) {
        const data = await adminTaxonomyService.list('collections', new URLSearchParams({ designer_id: '0', page: String(page), locale: 'fa' }));
        last = data.last_page;
        rows.push(...data.data.map(row => ({ id: row.id, name: row.translations.fa?.name || `#${row.id}` })));
      }
      setCards(rows);
    });
  }

  return <Stack spacing={1}>
    {message && <Alert severity={message.severity}>{message.text}</Alert>}
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }} flexWrap="wrap">
      {hasPermission(user?.permissions, 'catalog.taxonomies.moderate') && <>
        <TextField id="collection-limit" size="small" type="number" label={t('limitField')} value={limit} sx={{ minWidth: 260 }}
          slotProps={{ htmlInput: { min: 1, max: 1000 } }} onChange={event => setLimit(event.target.value)} />
        <Button variant="outlined" disabled={busy || limit === saved || !/^\d+$/.test(limit)}
          onClick={() => void run(async () => { await collectionSettings.saveLimit(Number(limit)); setSaved(limit); }, t('saved'))}>{t('save')}</Button>
      </>}
      {hasPermission(user?.permissions, 'catalog.taxonomies.update') &&
        <Button onClick={() => void openOrder()} disabled={busy}>{t('cardOrder')}</Button>}
    </Stack>
    <Dialog open={ordering} onClose={() => setOrdering(false)} fullWidth maxWidth="sm" aria-labelledby="card-order">
      <DialogTitle id="card-order">{t('cardOrder')}</DialogTitle>
      <DialogContent>
        {!cards && busy && <LinearProgress aria-label={t('loading')} />}
        {cards?.length === 0 && t('empty')}
        {cards && <SortableProducts items={cards} removable={false} disabled={busy} onChange={setCards} />}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setOrdering(false)}>{t('close')}</Button>
        <Button variant="contained" disabled={busy || !cards?.length}
          onClick={() => void run(async () => { await collectionSettings.order(cards!.map(card => card.id)); setOrdering(false); done(); }, t('orderSaved'))}>
          {t('saveOrder')}
        </Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
