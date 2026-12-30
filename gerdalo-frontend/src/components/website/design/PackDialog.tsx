'use client';

import { joinList } from '@/lib/joinList';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, Radio, RadioGroup,
  Stack, TextField, Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useMoney } from '@/components/website/cart/parts';
import { useOptionalCart } from '@/contexts/CartContext';
import { ApiError } from '@/lib/api-client';
import { useRouter } from '@/lib/router';
import { cartProblem, cartService } from '@/services/cartService';
import { designPacks, type PackOffers } from '@/services/designPackService';

/** The packs a combination may be ordered with. Nothing is offered until the answer is here (F-163). */
export function usePackOffers(variant: number | undefined, quantity = 1) {
  const locale = useLocale();
  const [offers, setOffers] = useState<PackOffers>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    setFailed(false);
    if (!variant) { setOffers(undefined); return; }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      designPacks.offers(locale, variant, Math.max(1, Math.floor(quantity) || 1), controller.signal).then(setOffers)
        .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [locale, variant, quantity, retry]);
  useEffect(() => { setOffers(undefined); }, [variant]);
  return { offers, failed, reload: () => setRetry(value => value + 1) };
}

/** A raw product with a design pack: the third way of ordering (F-274 to F-280). */
export default function PackDialog({ open, onClose, variant, stock, name, combination, beforeAdd }: {
  open: boolean; onClose: () => void; variant: number; stock: number; name: string; combination: string;
  /** Keeps the buyer's unfinished work before leaving for the cart; false stops the addition. */
  beforeAdd?: () => Promise<boolean>;
}) {
  const t = useTranslations('common.designPacks');
  const cartText = useTranslations('common.shoppingCart');
  const pricing = useTranslations('common.pricing');
  const locale = useLocale();
  const router = useRouter();
  const money = useMoney();
  const cart = useOptionalCart();
  const [quantity, setQuantity] = useState(1);
  const [chosen, setChosen] = useState<number>();
  const [urgent, setUrgent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const valid = Number.isInteger(quantity) && quantity >= 1 && quantity <= stock;
  const { offers, failed, reload } = usePackOffers(open ? variant : undefined, valid ? quantity : 1);
  const packs = offers?.packs ?? [];
  // A single pack needs no choosing.
  const pack = packs.find(item => item.id === chosen) ?? (packs.length === 1 ? packs[0] : undefined);
  const rush = urgent && offers?.rush ? offers.rush : 0;

  useEffect(() => { if (open) { setError(''); setQuantity(1); } }, [open]);

  async function add() {
    if (!pack || !offers || !valid) return;
    setBusy(true);
    setError('');
    try {
      if (beforeAdd && !await beforeAdd()) { setError(t('saveFirst')); return; }
      const send = () => cartService.addPack(locale, {
        variant_id: variant, pack_id: pack.id, urgent: !!rush, quantity, expected: offers.single!, expected_pack: pack.price + rush,
      });
      await (cart ? cart.run(send) : send());
      router.push('/cart/');
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : undefined;
      setError(code === 'pack' || code === 'rush' ? t(`${code}Gone`) : cartText(cartProblem(reason)));
      reload();
    } finally {
      setBusy(false);
    }
  }

  const row = (label: string, value: string, strong = false) => <Stack direction="row" justifyContent="space-between" gap={2}>
    <Typography fontWeight={strong ? 800 : 400}>{label}</Typography>
    <Typography fontWeight={strong ? 800 : 400} sx={{ flexShrink: 0 }}>{value}</Typography>
  </Stack>;

  return <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="sm" aria-labelledby="pack-title">
    <DialogTitle id="pack-title">{t('title')}</DialogTitle>
    <DialogContent>
      <Stack gap={2}>
        <Typography variant="body2" color="text.secondary">{joinList([name, combination].filter(Boolean), locale)}</Typography>
        <Typography variant="body2">{t('how')}</Typography>
        {failed && <Alert severity="error" action={<Button onClick={reload}>{t('retry')}</Button>}>{t('loadError')}</Alert>}
        {!offers ? !failed && <LinearProgress aria-label={t('loading')} />
          : !packs.length ? <Alert severity="info">{t('none')}</Alert>
            : <>
              <RadioGroup aria-label={t('packs')} value={pack?.id ?? ''} onChange={event => setChosen(Number(event.target.value))}>
                {packs.map(item => <FormControlLabel key={item.id} value={item.id} control={<Radio />} disabled={busy}
                  sx={{ alignItems: 'flex-start', m: 0, py: 1, borderBottom: '1px solid var(--line)' }}
                  label={<Stack gap={0.25} sx={{ pt: 1, overflowWrap: 'anywhere' }}>
                    <Typography fontWeight={800}>{item.name} — {money(item.price)}</Typography>
                    {item.description && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-line' }}>{item.description}</Typography>}
                    <Typography variant="caption" color="text.secondary">{t('included')}</Typography>
                  </Stack>} />)}
              </RadioGroup>
              {offers.rush !== null && <FormControlLabel disabled={busy} label={t('urgentChoice', { price: money(offers.rush) })}
                control={<Checkbox checked={urgent} onChange={event => setUrgent(event.target.checked)} />} />}
              <TextField type="number" size="small" label={pricing('quantity')} value={quantity || ''} error={!valid}
                helperText={!valid ? t('quantityRange', { max: stock }) : undefined}
                onChange={event => setQuantity(Number(event.target.value))} slotProps={{ htmlInput: { min: 1, max: stock, step: 1 } }} />
              {valid && offers.total !== null && <Stack gap={0.75} aria-live="polite">
                {row(t('goods'), money(offers.total))}
                {pack && row(t('pack'), money(pack.price))}
                {rush > 0 && row(t('urgent'), money(rush))}
                {pack && row(t('total'), money(offers.total + pack.price + rush), true)}
                <Typography variant="caption" color="text.secondary">{t('shippingLater')}</Typography>
              </Stack>}
              <Alert severity="warning">{t('noCancel')}</Alert>
            </>}
        {error && <Alert severity="error">{error}</Alert>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button variant="text" disabled={busy} onClick={onClose}>{t('close')}</Button>
      <Button variant="contained" loading={busy} disabled={!pack || !valid} onClick={() => void add()}>{t('add')}</Button>
    </DialogActions>
  </Dialog>;
}
