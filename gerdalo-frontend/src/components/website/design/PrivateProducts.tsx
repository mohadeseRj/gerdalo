'use client';

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import OrderPreview from '@/components/website/account/orders/OrderPreview';
import { useCart } from '@/contexts/CartContext';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { usePress } from '@/lib/use-press';
import { accountHome } from '@/services/accountHomeService';
import { designPacks, type PrivateProduct } from '@/services/designPackService';

/** "Work of a Gerdalo designer" in my designs: approved custom designs, to be ordered again (F-290, F-316). */
export default function PrivateProducts() {
  const t = useTranslations('common.designPacks');
  const locale = useLocale();
  const [items, setItems] = useState<PrivateProduct[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const abort = new AbortController();
    setFailed(false);
    designPacks.privateProducts(locale, abort.signal).then(result => setItems(result.data))
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [locale, retry]);

  return <Stack gap={2}>
    {failed && <Alert severity="error" action={<Button variant="text" onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>}>{t('privateError')}</Alert>}
    {!items && !failed && <LinearProgress aria-label={t('loading')} />}
    {items?.length === 0 && <Typography variant="body2" color="text.secondary">{t('privateEmpty')}</Typography>}
    {items?.map(item => <Item key={item.id} item={item}
      renamed={name => setItems(current => current?.map(other => other.id === item.id ? { ...other, name } : other))} />)}
  </Stack>;
}

function Item({ item, renamed }: { item: PrivateProduct; renamed: (name: string) => void }) {
  const t = useTranslations('common.designPacks');
  const text = useTranslations('common.myDesigns');
  const press = usePress();
  const [dialog, setDialog] = useState<'rename' | 'other'>();
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [nameFailed, setNameFailed] = useState(false);
  const locale = useLocale();
  const { reload } = useCart();
  const [variant, setVariant] = useState(item.variants.length === 1 ? String(item.variants[0].id) : '');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<'added' | 'stock' | 'orderError'>();
  const label = (option: PrivateProduct['variants'][number]) => [option.color, option.size].filter(Boolean).join(' · ') || item.name;

  async function order() {
    setBusy(true);
    setResult(undefined);
    try {
      await designPacks.orderPrivate(locale, item.id, Number(variant), press.id());
      press.done();
      setResult('added');
      reload();
    } catch (error) {
      setResult(error instanceof ApiError && error.code === 'stock' ? 'stock' : 'orderError');
    } finally {
      setBusy(false);
    }
  }

  async function rename() {
    setSaving(true);
    setNameFailed(false);
    try {
      renamed((await accountHome.rename(locale, item.id, name.trim())).name);
      setDialog(undefined);
    } catch {
      // The typed name stays in the dialog for another try (F-329).
      setNameFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return <Stack gap={1.5} sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', p: 2 }}>
    <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
      {item.previews.map(page => <OrderPreview key={page.page} order={item.order} line={item.line} page={page.page}
        alt={`${item.name} · ${page.name}`} size={92} />)}
      <Stack sx={{ minWidth: 0 }}>
        <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{item.name}</Typography>
        {item.name !== item.product && <Typography variant="body2" color="text.secondary">{item.product}</Typography>}
      </Stack>
    </Stack>
    {!item.variants.length ? <Typography variant="body2" color="text.secondary">{t('privateUnavailable')}</Typography>
      : <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }}>
        {item.variants.length > 1 && <TextField select size="small" label={t('privateVariant')} value={variant}
          onChange={event => setVariant(event.target.value)} sx={{ minWidth: 200 }}>
          {item.variants.map(option => <MenuItem key={option.id} value={String(option.id)}>{label(option)}</MenuItem>)}
        </TextField>}
        <Button variant="contained" disabled={busy || !variant} onClick={() => void order()} sx={{ alignSelf: 'flex-start' }}>{text('order')}</Button>
      </Stack>}
    <Stack direction="row" flexWrap="wrap" gap={1}>
      <Button variant="outlined" onClick={() => setDialog('other')}>{text('otherProduct')}</Button>
      <Button onClick={() => { setName(item.name); setNameFailed(false); setDialog('rename'); }}>{text('rename')}</Button>
    </Stack>
    <Dialog open={dialog === 'rename'} onClose={() => setDialog(undefined)} fullWidth maxWidth="xs">
      <DialogTitle>{text('rename')}</DialogTitle>
      <DialogContent>
        <TextField autoFocus fullWidth margin="dense" label={text('name')} value={name} onChange={event => setName(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 100 } }} />
        {nameFailed && <Alert severity="error">{text('renameFailed')}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={() => setDialog(undefined)}>{text('cancel')}</Button>
        <Button variant="contained" disabled={saving || !name.trim()} onClick={() => void rename()}>{text('save')}</Button>
      </DialogActions>
    </Dialog>
    {/* The same custom design on another product is a new pack with its own design fee (F-293). */}
    <Dialog open={dialog === 'other'} onClose={() => setDialog(undefined)} fullWidth maxWidth="xs">
      <DialogTitle>{text('otherTitle')}</DialogTitle>
      <DialogContent><Typography>{text('otherText')}</Typography></DialogContent>
      <DialogActions>
        <Button variant="text" onClick={() => setDialog(undefined)}>{text('cancel')}</Button>
        <Button component={Link} href="/products?type=raw" variant="contained">{text('chooseProduct')}</Button>
      </DialogActions>
    </Dialog>
    {result && <Alert severity={result === 'added' ? 'success' : 'error'}
      action={result === 'added' ? <Button component={Link} href="/cart/" variant="text">{t('seeCart')}</Button> : undefined}>
      {t(result === 'added' ? 'privateAdded' : result === 'stock' ? 'privateStock' : 'privateOrderError')}
    </Alert>}
  </Stack>;
}
