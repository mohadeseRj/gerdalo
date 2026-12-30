'use client';

import { Box, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { locationName, type AddressList, type AddressProvince } from '@/components/website/account/addresses/addressTypes';
import { LineImage, lineOptions, useMoney } from '@/components/website/cart/parts';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from '@/i18n/routing';
import apiClient from '@/lib/api-client';
import { formatProductPrice } from '@/lib/product-format';
import type { CartLine, Shipping } from '@/services/cartService';
import { card, day, hour } from './parts';

function Block({ id, title, edit, children }: { id: string; title: string; edit: { href: string; label: string }; children: ReactNode }) {
  const t = useTranslations('common.checkoutPayment');
  return <Paper component="section" sx={card} aria-labelledby={id}>
    <Stack gap={1.5}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2}>
        <Typography id={id} component="h2" variant="h6" fontWeight={800}>{title}</Typography>
        <Button component={Link} href={edit.href} size="small" variant="text" aria-label={edit.label}>{t('edit')}</Button>
      </Stack>
      {children}
    </Stack>
  </Paper>;
}

/** Recipient and address of this order. */
function Recipient({ id }: { id: number }) {
  const t = useTranslations('common.checkoutPayment');
  const account = useTranslations('common.accountAddresses');
  const locale = useLocale();
  const { user } = useAuth();
  const [data, setData] = useState<{ book: AddressList; locations: AddressProvince[] }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const options = { requiresAuth: true, disable401Redirect: true, cache: 'no-store' as const };
    setFailed(false);
    Promise.all([
      apiClient<{ data: AddressList }>(`/${locale}/v1/account/addresses`, options),
      apiClient<{ data: AddressProvince[] }>(`/${locale}/v1/account/address-locations`, { requiresAuth: true, disable401Redirect: true }),
    ]).then(([addresses, geography]) => setData({ book: addresses.data, locations: geography.data })).catch(() => setFailed(true));
  }, [locale, retry]);

  if (failed) return <Box><Typography color="error">{account('error')}</Typography><Button onClick={() => setRetry(value => value + 1)}>{account('retry')}</Button></Box>;
  const address = data?.book.addresses.find(item => item.id === id);
  if (!data || !address) return <LinearProgress />;
  const province = data.locations.find(item => item.id === address.province_id);
  const city = province?.cities.find(item => item.id === address.city_id);
  const name = address.recipient_is_other ? address.recipient_name : user?.full_name;
  const phone = address.recipient_is_other ? address.recipient_phone : user?.phone;

  return <Stack gap={0.5} sx={{ overflowWrap: 'anywhere' }}>
    <Typography fontWeight={700}>{t('recipient', { name: name ?? '' })} <bdi>{phone}</bdi></Typography>
    {province && city && <Typography variant="body2">{account('location', {
      province: locationName(province, locale), city: locationName(city, locale),
    })}</Typography>}
    <Typography variant="body2" color="text.secondary">{address.address_line}</Typography>
  </Stack>;
}

export default function ReviewSections({ shipping, lines }: { shipping: Shipping; lines: CartLine[] }) {
  const t = useTranslations('common.checkoutPayment');
  const packText = useTranslations('common.designPacks');
  const delivery = useTranslations('common.checkoutShipping');
  const locale = useLocale();
  const money = useMoney();
  const method = shipping.methods.find(item => item.id === shipping.method_id);
  const slot = method?.days.find(item => item.date === shipping.date)?.slots.find(item => item.key === shipping.slot);
  const time = !method ? '' : method.kind === 'courier'
    ? `${day(shipping.date!, locale, true)}${locale === 'fa' ? '، ' : ', '}${delivery('slot', { from: hour(slot?.from ?? '', locale), to: hour(slot?.to ?? '', locale) })}`
    : method.from === method.to ? delivery('rangeOne', { from: day(method.from!, locale) })
      : delivery('range', { from: day(method.from!, locale), to: day(method.to!, locale) });

  return <>
    <Block id="review-address" title={t('addressTitle')} edit={{ href: '/checkout/shipping', label: t('editAddress') }}>
      <Recipient id={shipping.address_id!} />
    </Block>
    {method && <Block id="review-delivery" title={t('deliveryTitle')} edit={{ href: '/checkout/shipping', label: t('editDelivery') }}>
      <Stack direction="row" justifyContent="space-between" gap={2}>
        <Box sx={{ minWidth: 0 }}>
          <Typography fontWeight={700}>{method.name}</Typography>
          <Typography variant="body2" color="text.secondary">{time}</Typography>
        </Box>
        <Typography fontWeight={800} sx={{ flexShrink: 0 }}>{method.cost ? money(method.cost) : delivery('free')}</Typography>
      </Stack>
    </Block>}
    <Block id="review-goods" title={t('goodsTitle')} edit={{ href: '/cart', label: t('editGoods') }}>
      <Stack component="ul" gap={2} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {lines.map(line => <Stack component="li" key={line.id} direction="row" gap={2}>
          <LineImage line={line} size={72} />
          <Stack gap={0.25} sx={{ minWidth: 0, flex: 1, overflowWrap: 'anywhere' }}>
            <Typography fontWeight={700}>{line.name}</Typography>
            {lineOptions(line, locale) && <Typography variant="body2" color="text.secondary">{lineOptions(line, locale)}</Typography>}
            {line.kind === 'private' && <Typography variant="body2" fontWeight={700}>{packText('privateLine')}</Typography>}
            {line.kind === 'pack' && <Typography variant="body2" fontWeight={700}>{packText('custom')}</Typography>}
            <Typography variant="body2">{t('quantity', { count: formatProductPrice(line.quantity, locale) })}</Typography>
            {line.total !== undefined && <Stack direction="row" gap={1} flexWrap="wrap">
              {line.original_total! > line.total && <Typography component="del" variant="body2" color="text.secondary">{money(line.original_total!)}</Typography>}
              <Typography variant="body2" fontWeight={800}>{money(line.total)}</Typography>
            </Stack>}
            {/* The other printed sides of a personal design; the first one is the main picture. */}
            {line.pages.length > 1 && <Stack direction="row" flexWrap="wrap" gap={1}>
              {line.pages.slice(1).map(page => <Box key={page.index} title={page.name}>
                <LineImage line={{ ...line, pages: [page], frame: null, image: null }} size={56} />
              </Box>)}
            </Stack>}
          </Stack>
        </Stack>)}
      </Stack>
    </Block>
  </>;
}
