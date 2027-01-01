'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress, Stack, Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { ApiError } from '@/lib/api-client';
import { designIds, type Design } from '@/lib/editor';
import { formatProductPrice } from '@/lib/product-format';
import { withLocalePrefix } from '@/lib/redirects';
import { accountOrders, revisionProblem } from '@/services/accountOrdersService';
import { cartProblem, cartService, type Cart } from '@/services/cartService';
import { prices, type QuoteLine } from '@/services/priceService';
import { request, type Draft, type Project } from './projects';
import type { useSave } from './useSave';

type Offer = { index: number; name: string; expected: number };
type Done = { project?: string; draft?: string | null; updated: boolean };
const waiting = 'editor-add';

async function quote(design: Design) {
  const areas = design.pages.flatMap((page, i) => page.length ? [i] : []);
  const result = await prices.quote([{ variant_id: design.variant.id, quantity: 1, areas, design_ids: designIds(design) }], new AbortController().signal);
  return result.lines[0];
}

const price = async (design: Design) => (await quote(design)).unit;

/** From a confirmed mockup to the cart: adding products, or updating the line being edited (F-215, F-216). */
export function useCartOrder({ state, saved, owner, line, revision, report, repriced }: {
  state: Draft; saved: ReturnType<typeof useSave>; owner: boolean; line?: string; report: (message: string) => void;
  /** The order whose design is being fixed; confirming sends it for review instead of to the cart. */
  revision?: number;
  /** The open product's price turned out to be newer than the one shown. */
  repriced: (line: QuoteLine) => void;
}) {
  const t = useTranslations('common.shoppingCart');
  const labels = useTranslations('common.interfaceLabels');
  const orderText = useTranslations('common.accountOrders');
  const locale = useLocale();
  const [requested, setRequested] = useState(false);
  const [busy, setBusy] = useState(false);
  const [choose, setChoose] = useState<(Offer & { picked: boolean })[]>();
  const [changed, setChanged] = useState<Offer[]>();
  const [expired, setExpired] = useState<Offer[]>();
  const [done, setDone] = useState<Done>();
  const amount = useCallback((value: number) => formatProductPrice(value, locale) + ' ' + labels("currency"), [locale, labels]);

  function fail(error: unknown) {
    if (error instanceof ApiError && !error.status) { report(t(cartProblem(error))); return; }
    const code = error instanceof ApiError ? error.code : undefined;
    report(t(code === 'stock' ? 'stockError' : code === 'unavailable' ? 'unavailableError' : code === 'design' ? 'design'
      : code === 'conflict' ? 'conflict' : code === 'approval' ? 'approveAgain' : 'addError'));
  }

  async function send(offers: Offer[], asNew = false) {
    setBusy(true);
    report('');
    try {
      if (!owner) {
        sessionStorage.setItem(waiting, JSON.stringify(offers));
        await saved.login();
        return;
      }
      const project = await saved.save();
      if (!project) return;
      let result: Cart;
      if (line && !asNew) result = await cartService.updateDesign(locale, line, project.revision, offers[0].expected);
      else result = await cartService.addDesigns(locale, {
        project: project.id, revision: project.revision, items: offers.map(({ index, expected }) => ({ index, expected })),
      });
      // The added products left this draft, so nothing here may be saved back into it.
      saved.stop();
      const first = result.lines.find(item => item.id === (result.added?.[0] ?? result.line));
      setDone({ project: first?.project_id ?? undefined, draft: result.draft, updated: !!line && !asNew });
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      if (code === 'expired') setExpired(offers);
      else if (code === 'price') {
        try {
          const current = await Promise.all(offers.map(async offer => ({ offer, fresh: await quote(state.designs[offer.index]) })));
          const open = current.find(item => item.offer.index === state.current);
          if (open) repriced(open.fresh);
          setChanged(current.map(({ offer, fresh }) => ({ ...offer, expected: fresh.unit })));
        } catch { fail(error); }
      } else fail(error);
    } finally { setBusy(false); }
  }

  async function sendRevision() {
    try {
      if (!owner) { await saved.login(); return; }
      if (!await saved.save()) return;
      await accountOrders.revision(locale, revision!);
      saved.stop();
      location.assign(withLocalePrefix(`/account/orders/${revision}/`, locale) + '?sent=1');
    } catch (error) { report(orderText(`revisionProblems.${revisionProblem(error)}`)); }
  }

  async function start(indices?: number[]) {
    setBusy(true);
    report('');
    try {
      if (revision) { await sendRevision(); return; }
      const approved = state.designs.flatMap((design, i) => design.approved && design.model.slug && (!indices || indices.includes(i)) ? [i] : []);
      if (!approved.length) return;
      const offers = await Promise.all(approved.map(async index => ({
        index, name: state.designs[index].model.name, expected: await price(state.designs[index]),
      })));
      // With several confirmed products the buyer picks which of them go now.
      if (offers.length > 1) setChoose(offers.map(offer => ({ ...offer, picked: true })));
      else await send(offers);
    } catch (error) { fail(error); }
    finally { setBusy(false); }
  }

  // Runs after the confirmation has reached the draft that gets saved.
  useEffect(() => {
    if (!requested) return;
    setRequested(false);
    void start();
  }, [requested, state]); // eslint-disable-line react-hooks/exhaustive-deps

  // Back from signing in: the addition asked for before happens once.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !owner || saved.status !== 'saved' || !saved.project || saved.project.guest) return;
    const stored = sessionStorage.getItem(waiting);
    if (!stored) return;
    resumed.current = true;
    sessionStorage.removeItem(waiting);
    void send(JSON.parse(stored) as Offer[]);
  }, [owner, saved.status]); // eslint-disable-line react-hooks/exhaustive-deps

  async function again(swap: boolean) {
    setBusy(true);
    try {
      const copy = await request<Project>('/' + done!.project + '/copy', 'POST');
      location.assign(withLocalePrefix('/editor/', locale) + '?project=' + copy.id + (swap ? '&swap=1' : ''));
    } catch (error) {
      report(t(error instanceof ApiError && error.code === 'capacity' ? 'capacity' : 'addError'));
      setDone(undefined);
      setBusy(false);
    }
  }
  const go = (path: string, query = '') => location.assign(withLocalePrefix(path, locale) + query);

  const dialogs = <>
    <Dialog open={!!choose} onClose={() => setChoose(undefined)} fullWidth maxWidth="xs">
      <DialogTitle>{t('choose')}</DialogTitle>
      <DialogContent><Stack>
        {choose?.map((offer, i) => <FormControlLabel key={offer.index} label={offer.name + ' · ' + amount(offer.expected)}
          control={<Checkbox checked={offer.picked} onChange={event => setChoose(choose.map((item, at) => at === i ? { ...item, picked: event.target.checked } : item))} />} />)}
      </Stack></DialogContent>
      <DialogActions>
        <Button variant="text" onClick={() => setChoose(undefined)}>{t('cancel')}</Button>
        <Button variant="contained" disabled={busy || !choose?.some(offer => offer.picked)} onClick={() => {
          const picked = choose!.filter(offer => offer.picked);
          setChoose(undefined);
          void send(picked);
        }}>{t('add')}</Button>
      </DialogActions>
    </Dialog>
    <Dialog open={!!changed} onClose={() => setChanged(undefined)} fullWidth maxWidth="xs">
      <DialogContent><Stack gap={1}>
        {changed?.map(offer => <Alert key={offer.index} severity="warning">{t('newPrice', { name: offer.name, price: amount(offer.expected) })}</Alert>)}
      </Stack></DialogContent>
      <DialogActions>
        <Button variant="text" onClick={() => setChanged(undefined)}>{t('cancel')}</Button>
        <Button variant="contained" onClick={() => { const offers = changed!; setChanged(undefined); void send(offers); }}>{t('acceptPrice')}</Button>
      </DialogActions>
    </Dialog>
    <Dialog open={!!expired} onClose={() => setExpired(undefined)} fullWidth maxWidth="xs">
      <DialogContent><Typography>{t('lineExpired')}</Typography></DialogContent>
      <DialogActions>
        <Button variant="text" onClick={() => setExpired(undefined)}>{t('cancel')}</Button>
        <Button variant="contained" onClick={() => { const offers = expired!; setExpired(undefined); void send(offers, true); }}>{t('addNew')}</Button>
      </DialogActions>
    </Dialog>
    <Dialog open={!!done} fullWidth maxWidth="xs">
      <DialogTitle role="status">{t(done?.updated ? 'updated' : 'added')}</DialogTitle>
      <DialogContent><Stack gap={1}>
        {busy && <LinearProgress />}
        <Button variant="contained" onClick={() => go('/cart/')}>{t('viewFull')}</Button>
        {done && !done.updated && done.project && <>
          <Button variant="outlined" disabled={busy} onClick={() => void again(false)}>{t('otherVariant')}</Button>
          <Button variant="outlined" disabled={busy} onClick={() => void again(true)}>{t('otherProduct')}</Button>
        </>}
        {done?.draft && <Button variant="text" onClick={() => go('/editor/', '?project=' + done.draft)}>{t('keepDesigning')}</Button>}
      </Stack></DialogContent>
    </Dialog>
  </>;

  return { busy, dialogs, start, request: () => setRequested(true) };
}
