'use client';

import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, Radio, RadioGroup,
  Stack, TextField, Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import { useMoney } from '@/components/website/cart/parts';
import { request, type Project } from '@/components/website/editor/projects';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { Link, useRouter } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { usePress } from '@/lib/use-press';
import { accountHome, type SavedDesign } from '@/services/accountHomeService';
import { Thumbnail } from '@/components/website/editor/Thumbnail';

/** Designs that went to the cart stay here without a deadline (F-316 to F-319). */
export default function ReadyDesigns() {
  const t = useTranslations('common.myDesigns');
  const cart = useTranslations('common.shoppingCart');
  const locale = useLocale();
  const [designs, setDesigns] = useState<Project[]>();
  const [offers, setOffers] = useState<Record<string, SavedDesign>>({});
  const [failed, setFailed] = useState(false);

  const load = useCallback(() => {
    setFailed(false);
    Promise.all([request<Project[]>('?kept=1'), accountHome.savedDesigns(locale)])
      .then(([list, saved]) => {
        setOffers(Object.fromEntries(saved.data.map(item => [item.id, item])));
        setDesigns(list);
      })
      .catch(() => setFailed(true));
  }, [locale]);
  useEffect(load, [load]);

  return <Stack gap={2}>
    {failed && <Alert severity="error" action={<Button variant="text" onClick={load}>{cart('retry')}</Button>}>{cart('loadDesigns')}</Alert>}
    {!designs && !failed && <LinearProgress />}
    {designs?.length === 0 && <Typography variant="body2" color="text.secondary">{cart('noDesigns')}</Typography>}
    {designs?.map(project => <Item key={project.id} project={project} offer={offers[project.id]} reload={load}
      change={next => setDesigns(current => current?.map(item => item.id === next.id ? next : item))}
      removed={() => setDesigns(current => current?.filter(item => item.id !== project.id))} />)}
    <Typography variant="caption" color="text.secondary">{t('single')}</Typography>
  </Stack>;
}

function Item({ project, offer, reload, change, removed }: {
  project: Project; offer?: SavedDesign; reload: () => void; change: (project: Project) => void; removed: () => void;
}) {
  const t = useTranslations('common.myDesigns');
  const cart = useTranslations('common.shoppingCart');
  const editor = useTranslations('common.editor');
  const studio = useTranslations('studio');
  const locale = useLocale();
  const money = useMoney();
  const router = useRouter();
  const { user } = useAuth();
  const { reload: reloadCart } = useCart();
  const press = usePress();
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState<'order' | 'rename' | 'delete'>();
  const [variant, setVariant] = useState('');
  const [name, setName] = useState('');
  /** The message key shown under this design, next to the pressed button. */
  const [message, setMessage] = useState<string>();

  const current = offer?.variants.find(item => item.id === offer.variant);
  const label = (item: SavedDesign['variants'][number]) => [item.color, item.size].filter(Boolean).join(' · ') || offer?.product || '';

  async function run(action: () => Promise<void>, problem: (code?: string) => string) {
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
    } catch (error) {
      setMessage(problem(error instanceof ApiError ? error.code : undefined));
    } finally {
      setBusy(false);
    }
  }

  const order = (id: number) => run(async () => {
    await accountHome.orderDesign(locale, project.id, id, press.id());
    press.done();
    setDialog(undefined);
    setMessage('added');
    reloadCart();
    reload();
  }, code => {
    setDialog(undefined);
    reload();
    return code === 'stock' || code === 'design' || code === 'stopped' || code === 'approval' ? `reasons.${code}` : 'orderFailed';
  });

  /** A change starts a new draft; this design and the orders made from it stay as they are (F-317). */
  const copy = (swap: boolean) => run(async () => {
    const made = await request<Project>('/' + project.id + '/copy', 'POST');
    router.push('/editor/?project=' + made.id + (swap ? '&swap=1' : ''));
  }, code => code === 'capacity' ? 'capacity' : 'saveError');

  const rename = () => run(async () => {
    change(await request<Project>('/' + project.id, 'PATCH', { name: name.trim(), revision: project.revision }));
    setDialog(undefined);
  }, () => { setDialog(undefined); return 'renameFailed'; });

  const remove = () => run(async () => {
    await request('/' + project.id, 'DELETE', { revision: project.revision });
    removed();
  }, code => { setDialog(undefined); return code === 'in_cart' ? 'inCartDesign' : code === 'in_order' ? 'inOrderDesign' : 'saveError'; });

  const text = (key: string) => key === 'capacity' ? editor('capacity')
    : key === 'saveError' || key === 'inCartDesign' || key === 'inOrderDesign' ? cart(key) : t(key);

  const sellable = !!user?.can_sell && project.snapshot?.items.some(item => item.pages.some(page => page.length));

  return <Stack gap={1.5} sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', p: 2 }}>
    <Stack direction="row" gap={1.5} alignItems="center">
      <Thumbnail project={project} />
      <Stack sx={{ minWidth: 0, flex: 1 }}>
        <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{project.name}</Typography>
        {offer && <Typography variant="body2" color="text.secondary">
          {[offer.product, current?.color, current?.size].filter(Boolean).join(' · ')}
        </Typography>}
      </Stack>
    </Stack>
    {offer?.reason && <Typography variant="body2" color="text.secondary">{t(`reasons.${offer.reason}`)}</Typography>}
    {!!offer?.variants.length && !current && <Typography variant="body2" color="text.secondary">{t('variantGone')}</Typography>}
    {message && <Alert severity={message === 'added' ? 'success' : 'warning'} onClose={() => setMessage(undefined)}
      action={message === 'added' ? <Button component={Link} href="/cart/" variant="text">{t('seeCart')}</Button> : undefined}>
      {text(message)}
    </Alert>}
    <Stack direction="row" flexWrap="wrap" gap={1}>
      <Button variant="contained" disabled={busy || !offer?.variants.length} onClick={() => {
        setVariant(String(current?.id ?? offer!.variants[0].id));
        setDialog('order');
      }}>{t('order')}</Button>
      <Button variant="outlined" disabled={busy} onClick={() => void copy(false)}>{t('edit')}</Button>
      <Button variant="outlined" disabled={busy} onClick={() => void copy(true)}>{t('otherProduct')}</Button>
      {sellable && <Button component={Link} href={'/studio/designs/selling/new/?project=' + project.id}>{studio('offer')}</Button>}
      <Button onClick={() => { setName(project.name); setDialog('rename'); }}>{t('rename')}</Button>
      <Button color="error" onClick={() => setDialog('delete')}>{t('remove')}</Button>
    </Stack>

    <Dialog open={dialog === 'order'} onClose={() => setDialog(undefined)} fullWidth maxWidth="xs">
      <DialogTitle>{t('choose')}</DialogTitle>
      <DialogContent>
        <RadioGroup value={variant} onChange={event => setVariant(event.target.value)}>
          {offer?.variants.map(item => <FormControlLabel key={item.id} value={String(item.id)} control={<Radio />}
            label={`${label(item)} — ${money(item.price)}`} />)}
        </RadioGroup>
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={() => setDialog(undefined)}>{t('cancel')}</Button>
        <Button variant="contained" disabled={busy || !variant} onClick={() => void order(Number(variant))}>{t('add')}</Button>
      </DialogActions>
    </Dialog>
    <Dialog open={dialog === 'rename'} onClose={() => setDialog(undefined)} fullWidth maxWidth="xs">
      <DialogTitle>{t('rename')}</DialogTitle>
      <DialogContent>
        <TextField autoFocus fullWidth margin="dense" label={t('name')} value={name} onChange={event => setName(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 100 } }} />
      </DialogContent>
      <DialogActions>
        <Button variant="text" onClick={() => setDialog(undefined)}>{t('cancel')}</Button>
        <Button variant="contained" disabled={busy || !name.trim()} onClick={() => void rename()}>{t('save')}</Button>
      </DialogActions>
    </Dialog>
    <Dialog open={dialog === 'delete'} onClose={() => setDialog(undefined)}>
      <DialogTitle>{cart('deleteDesign')}</DialogTitle>
      <DialogActions>
        <Button variant="text" onClick={() => setDialog(undefined)}>{t('cancel')}</Button>
        <Button variant="contained" disabled={busy} onClick={() => void remove()}>{editor('apply')}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
