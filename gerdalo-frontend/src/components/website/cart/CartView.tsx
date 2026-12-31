'use client';

import { joinList } from '@/lib/joinList';
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, Paper, Snackbar, Stack, Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import Section from '@/components/website/ds/Section';
import PriceBreakdown from '@/components/website/products/PriceBreakdown';
import { useMarketplaceLogin } from '@/components/website/auth/useMarketplaceLogin';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { Link } from '@/i18n/routing';
import { buildSignInUrl } from '@/lib/redirects';
import { useRouter } from '@/lib/router';
import { formatProductPrice } from '@/lib/product-format';
import { cartProblem, cartService, clock, type Cart, type CartLine } from '@/services/cartService';
import { request, type Project } from '@/components/website/editor/projects';
import { LineImage, QuantityControl, lineHref, lineOptions, useMoney, useNow } from './parts';

const card = { border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', bgcolor: 'var(--paper-0)', p: { xs: 2, md: 2.5 }, boxShadow: 'none' };

export default function CartView() {
  const t = useTranslations('common.shoppingCart');
  const packText = useTranslations('common.designPacks');
  const detail = useTranslations('common.productDetail');
  const locale = useLocale();
  const router = useRouter();
  const money = useMoney();
  const { user, loading } = useAuth();
  const { cart, failed, skew, reload, run } = useCart();
  const openLogin = useMarketplaceLogin();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [undo, setUndo] = useState<{ id: string; name: string }>();
  const [clearing, setClearing] = useState(false);
  const [viewing, setViewing] = useState<CartLine>();
  const [drafts, setDrafts] = useState(false);
  const buyer = user?.type === 'customer' || user?.type === 'designer';
  const lines = cart?.lines ?? [];
  const now = useNow(!!lines.length, skew);
  const blocked = lines.some(line => line.problem);

  useEffect(() => {
    if (buyer && cart && !cart.lines.length) request<Project[]>().then(list => setDrafts(list.length > 0)).catch(() => undefined);
  }, [buyer, cart]);

  // After signing in from "continue", go on to shipping; an emptied cart stays here with its notices.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !buyer || !cart || new URLSearchParams(window.location.search).get('checkout') !== '1') return;
    resumed.current = true;
    if (cart.lines.length && !blocked) router.replace('/checkout/shipping/');
    else window.history.replaceState(window.history.state, '', window.location.pathname);
  }, [buyer, cart, blocked, router]);

  async function act(action: () => Promise<Cart>) {
    setBusy(true);
    setError('');
    try {
      return await run(action);
    } catch (reason) {
      setError(t(cartProblem(reason)));
      reload();
    } finally {
      setBusy(false);
    }
  }
  async function remove(line: CartLine) {
    if (await act(() => cartService.remove(locale, line.id))) setUndo({ id: line.id, name: line.name });
  }
  function proceed() {
    if (buyer) router.push('/checkout/shipping/');
    else router.push(buildSignInUrl('/cart/?checkout=1'));
  }

  if (user?.type === 'admin') return <Section><Alert severity="info">{t('empty')}</Alert></Section>;
  if (!cart) return <Section>{failed
    ? <Alert severity="error" action={<Button onClick={reload}>{t('retry')}</Button>}>{t(failed)}</Alert>
    : <LinearProgress sx={{ "@media (scripting: none)": { display: "none" } }} />}</Section>;

  const ended = cart.removed.filter(line => line.reason === 'reservation');
  const expired = cart.removed.filter(line => line.reason === 'expired');

  return <Box sx={{ bgcolor: 'var(--paper-0)', py: { xs: 3, md: 5 } }}><Section>
    <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2} mb={2}>
      <Typography component="h1" variant="h4" sx={{ fontWeight: 800, fontSize: { xs: '1.6rem', md: '2rem' } }}>{t('title')}</Typography>
      {lines.length > 1 && <Button color="error" variant="text" disabled={busy} onClick={() => setClearing(true)}>{t('removeAll')}</Button>}
    </Stack>

    <Stack gap={1} mb={lines.length || cart.removed.length ? 2 : 0}>
      {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {cart.reservation && !!lines.length && <Alert severity="info">{t('reserved', { time: clock(Date.parse(cart.reservation.expires_at) - now, locale) })}</Alert>}
      {ended.length > 0 && <Alert severity="warning" action={<Button disabled={busy} onClick={() => void act(() => cartService.restore(locale))}>{t('addAllAgain')}</Button>}>
        {t('reservationEnded', { names: joinList(ended.map(line => line.name), locale) })}
      </Alert>}
      {expired.map(line => <Alert key={line.id} severity="warning" onClose={() => void act(() => cartService.dismiss(locale, line.id))} closeText={t('dismiss')}
        action={<Stack direction="row">
          <Button disabled={busy} onClick={() => void act(() => cartService.restore(locale, line.id))}>{t('addAgain')}</Button>
          <Button disabled={busy} variant="text" onClick={() => void act(() => cartService.dismiss(locale, line.id))}>{t('dismiss')}</Button>
        </Stack>}>{t('expired', { name: line.name })}</Alert>)}
    </Stack>

    {!lines.length ? <Paper sx={{ ...card, textAlign: 'center', py: 6 }}>
      <Stack gap={2} alignItems="center">
        <Typography variant="h6">{t('empty')}</Typography>
        {cart.removed.length > 0 && <Typography color="text.secondary">{t('allExpired')}</Typography>}
        <Button component={Link} href="/products" variant="contained">{t('browse')}</Button>
        {drafts && <Button component={Link} href="/studio/designs/" variant="outlined">{t('resume')}</Button>}
        {!loading && !user && <Button variant="text" onClick={openLogin}>{t('login')}</Button>}
      </Stack>
    </Paper> : <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(280px,360px)' } }}>
      <Stack component="ul" gap={2} sx={{ m: 0, p: 0, listStyle: 'none', minWidth: 0 }}>
        {lines.map(line => {
          const left = Date.parse(line.expires_at) - now;
          return <Paper component="li" key={line.id} sx={card}>
            <Stack direction="row" gap={2} sx={{ opacity: line.problem ? .55 : 1 }}>
              <Link href={lineHref(line)} prefetch={false} aria-label={line.name}><LineImage line={line} /></Link>
              <Stack gap={0.5} sx={{ minWidth: 0, flex: 1, overflowWrap: 'anywhere' }}>
                <Link href={lineHref(line)} prefetch={false} style={{ fontWeight: 800 }}>{line.name}</Link>
                {lineOptions(line, locale) && <Typography variant="body2" color="text.secondary">{lineOptions(line, locale)}</Typography>}
                {line.kind === 'design' && <Stack direction="row" flexWrap="wrap" gap={1}>
                  <Button size="small" variant="text" onClick={() => setViewing(line)}>{t('viewDesign')}</Button>
                  <Button size="small" variant="text" component={Link} href={'/editor/?project=' + line.project_id + '&line=' + line.id}>{t('editDesign')}</Button>
                </Stack>}
                {line.kind === 'private' && <Typography variant="body2" fontWeight={700}>{packText('privateLine')}</Typography>}
                {line.kind === 'pack' && <Typography variant="body2" fontWeight={700}>
                  {line.problem ? packText('custom') : packText('lineWith', { name: cart.packs.find(pack => pack.key === line.pack_key)?.name ?? '' })}
                </Typography>}
                {line.unit !== undefined && <>
                  <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                    <Typography variant="body2">{t('unit')}:</Typography>
                    {line.original_unit! > line.unit && <Typography component="del" variant="body2" color="text.secondary">{money(line.original_unit!)}</Typography>}
                    <Typography variant="body2" fontWeight={700}>{money(line.unit)}</Typography>
                  </Stack>
                </>}
              </Stack>
            </Stack>
            <Stack gap={1} mt={1.5}>
              {line.problem && <Alert severity="error">{t(line.problem)}</Alert>}
              {line.price_changed && <Alert severity="warning">{t('priceChanged')}</Alert>}
              {line.stock_reduced && <Alert severity="warning">{t('stockReduced')}</Alert>}
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                <QuantityControl line={line} busy={busy} remove={() => void remove(line)}
                  change={quantity => void act(() => cartService.quantity(locale, line.id, quantity))} />
                {line.quantity > 1 && <Button size="small" color="error" variant="text" disabled={busy} onClick={() => void remove(line)}>{t('delete')}</Button>}
                {line.total !== undefined && <Typography fontWeight={800}>{t('lineTotal')}: {money(line.total)}</Typography>}
              </Stack>
              {line.display && <PriceBreakdown label={detail('priceDetails')} line={{ variant_id: line.variant_id, unit: line.unit!, total: line.total!, display: line.display,
                original_unit: line.original_unit!, discount: line.original_unit! - line.unit!, discount_amount: line.original_total! - line.total!,
                saving_percent: line.saving_percent ?? 0 }} />}
              {!cart.reservation && <Typography variant="caption" role="timer" color={left <= 5 * 60000 ? 'error.main' : 'text.secondary'}
                fontWeight={left <= 5 * 60000 ? 800 : 400}>{t('timeLeft', { time: clock(left, locale) })}</Typography>}
            </Stack>
          </Paper>;
        })}
      </Stack>

      <Paper component="aside" sx={{ ...card, position: { md: 'sticky' }, top: { md: 96 } }}>
        <Stack gap={1.5}>
          <Stack direction="row" justifyContent="space-between" gap={2}>
            <Typography>{t('goods', { count: formatProductPrice(cart.summary.quantity, locale) })}</Typography><Typography>{money(cart.summary.original)}</Typography>
          </Stack>
          {cart.summary.discount > 0 && <Stack direction="row" justifyContent="space-between" gap={2}>
            <Typography>{t('discount')}</Typography><Typography color="error.main">{money(cart.summary.discount)}</Typography>
          </Stack>}
          {cart.packs.map(pack => <Stack key={pack.key} gap={0.5}>
            <Stack direction="row" justifyContent="space-between" gap={2}>
              <Typography sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>{packText('packFor', { name: pack.name, product: pack.product })}</Typography>
              <Typography sx={{ flexShrink: 0 }}>{money(pack.price)}</Typography>
            </Stack>
            {pack.rush !== null && <FormControlLabel sx={{ m: 0 }} label={<Typography variant="body2">{packText('urgentChoice', { price: money(pack.rush) })}</Typography>}
              control={<Checkbox size="small" checked={pack.urgent} disabled={busy}
                onChange={event => void act(() => cartService.urgent(locale, pack.line, event.target.checked))} />} />}
          </Stack>)}
          <Stack direction="row" justifyContent="space-between" gap={2} sx={{ borderTop: '1px solid var(--line)', pt: 1.5 }}>
            <Typography fontWeight={800}>{t('total')}</Typography><Typography fontWeight={800}>{money(cart.summary.payable)}</Typography>
          </Stack>
          {cart.packs.length > 0 && <Alert severity="warning">{packText('noCancel')}</Alert>}
          {blocked && <Alert severity="warning">{t('blocked')}</Alert>}
          <Typography variant="caption" color="text.secondary">{t('shippingNote')}</Typography>
          <Button variant="contained" size="large" disabled={blocked || busy || loading} onClick={proceed}>{t('continue')}</Button>
        </Stack>
      </Paper>
    </Box>}

    <Snackbar open={!!undo} autoHideDuration={6000} onClose={(_, reason) => { if (reason !== 'clickaway') setUndo(undefined); }}
      message={undo && t('removed', { name: undo.name })} sx={{ bottom: { xs: 80, lg: 24 } }}
      action={<Button size="small" variant="contained" onClick={() => {
        const id = undo!.id;
        setUndo(undefined);
        void act(() => cartService.restore(locale, id));
      }}>{t('undo')}</Button>} />
    <Dialog open={clearing} onClose={() => setClearing(false)}>
      <DialogTitle>{t('removeAllTitle')}</DialogTitle>
      <DialogActions>
        <Button variant="text" onClick={() => setClearing(false)}>{t('cancel')}</Button>
        <Button color="error" variant="contained" onClick={() => { setClearing(false); void act(() => cartService.remove(locale)); }}>{t('removeAll')}</Button>
      </DialogActions>
    </Dialog>
    <Dialog open={!!viewing} onClose={() => setViewing(undefined)} fullWidth maxWidth="xs">
      {viewing && <>
        <DialogTitle>{t('preview', { name: viewing.name })}</DialogTitle>
        <DialogContent><Stack gap={2} alignItems="center">
          {viewing.pages.map(page => <Stack key={page.index} alignItems="center" gap={0.5}>
            <LineImage line={{ ...viewing, pages: [page], frame: page.index === viewing.pages[0].index ? viewing.frame : null, image: page.index === viewing.pages[0].index ? viewing.image : null }} size={260} />
            <Typography variant="caption">{page.name}</Typography>
          </Stack>)}
        </Stack></DialogContent>
        <DialogActions><Button onClick={() => setViewing(undefined)}>{t('close')}</Button></DialogActions>
      </>}
    </Dialog>
  </Section></Box>;
}
