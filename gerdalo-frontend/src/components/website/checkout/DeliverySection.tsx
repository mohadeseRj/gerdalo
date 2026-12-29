'use client';

import { Alert, Box, Button, Paper, Radio, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { LineImage, useMoney } from '@/components/website/cart/parts';
import { formatProductPrice } from '@/lib/product-format';
import type { CartLine, Shipping, ShippingMethod } from '@/services/cartService';
import { card, choice, day, hour } from './parts';

type Props = {
  state: Shipping;
  lines: CartLine[];
  busy: boolean;
  select: (value: { method_id?: number; date?: string; slot?: string }) => void;
};

export default function DeliverySection({ state, lines, busy, select }: Props) {
  const t = useTranslations('common.checkoutShipping');
  const locale = useLocale();
  const money = useMoney();

  const time = (method: ShippingMethod) => method.kind === 'courier' ? t('courierTime')
    : method.from === method.to ? t('rangeOne', { from: day(method.from!, locale) })
      : t('range', { from: day(method.from!, locale), to: day(method.to!, locale) });

  return <Paper component="section" sx={card} aria-labelledby="shipping-method">
    <Stack gap={2}>
      <Typography id="shipping-method" component="h2" variant="h6" fontWeight={800}>{t('methodTitle')}</Typography>
      {state.notice && <Alert severity="warning">{t(state.notice === 'slot' ? 'slotTaken' : 'methodGone')}</Alert>}
      {!state.address_id ? <Typography color="text.secondary">{t('methodFirst')}</Typography>
        : !state.methods.length ? <Alert severity="warning">{t('noMethod')}. {t('otherAddress')}</Alert>
          : <>
            {state.methods.map(method => {
              const selected = method.id === state.method_id;
              return <Box key={method.id} sx={{ ...choice(selected), p: 1, minWidth: 0 }}>
                <Stack component="label" direction="row" alignItems="center" gap={1} sx={{ cursor: 'pointer' }}>
                  <Radio name="method" checked={selected} disabled={busy} onChange={() => select({ method_id: method.id })} />
                  <Stack sx={{ flex: 1, minWidth: 0 }}>
                    <Typography fontWeight={700}>{method.name}</Typography>
                    <Typography variant="body2" color="text.secondary">{time(method)}</Typography>
                    {method.free_remaining !== null && <Typography variant="caption">{t('freeRemaining', { amount: money(method.free_remaining) })}</Typography>}
                  </Stack>
                  <Typography fontWeight={800} sx={{ flexShrink: 0 }}>{method.cost ? money(method.cost) : t('free')}</Typography>
                </Stack>
                {selected && method.kind === 'courier' && <Box mt={1}>
                  <Typography variant="body2" fontWeight={700} mb={1}>{t('chooseTime')}</Typography>
                  <Stack direction="row" gap={1} sx={{ overflowX: 'auto', pb: 1 }}>
                    {method.days.map(item => <Stack key={item.date} gap={1} sx={{ ...choice(item.date === state.date), p: 1, minWidth: 136, flexShrink: 0, opacity: item.closed ? .55 : 1 }}>
                      <Typography variant="body2" fontWeight={700} textAlign="center">{day(item.date, locale, true)}</Typography>
                      {item.closed ? <Typography variant="caption" textAlign="center">{t('closedDay')}</Typography>
                        : item.slots.map(slot => {
                          const chosen = item.date === state.date && slot.key === state.slot;
                          return <Button key={slot.key} size="small" variant={chosen ? 'contained' : 'outlined'} aria-pressed={chosen}
                            disabled={busy || slot.full} onClick={() => select({ method_id: method.id, date: item.date, slot: slot.key })}
                            sx={{ flexDirection: 'column', minHeight: 44 }}>
                            {t('slot', { from: hour(slot.from, locale), to: hour(slot.to, locale) })}
                            {slot.full && <Typography component="span" variant="caption">{t('fullSlot')}</Typography>}
                          </Button>;
                        })}
                    </Stack>)}
                  </Stack>
                </Box>}
              </Box>;
            })}
          </>}
      <Box sx={{ borderTop: '1px solid var(--line)', pt: 2 }}>
        <Typography variant="body2" fontWeight={700} mb={1}>{t('parcel')}</Typography>
        <Stack component="ul" direction="row" flexWrap="wrap" gap={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
          {lines.map(line => <Stack component="li" key={line.id} alignItems="center" gap={0.5} title={line.name}>
            <LineImage line={line} size={64} />
            <Typography variant="caption" aria-label={`${line.name} × ${line.quantity}`}>×{formatProductPrice(line.quantity, locale)}</Typography>
          </Stack>)}
        </Stack>
      </Box>
    </Stack>
  </Paper>;
}
