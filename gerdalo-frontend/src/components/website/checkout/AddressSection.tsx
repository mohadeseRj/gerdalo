'use client';

import { Add } from '@mui/icons-material';
import { Alert, Box, Button, LinearProgress, Paper, Radio, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useState } from 'react';
import AddressDialog from '@/components/website/account/addresses/AddressDialog';
import { locationName, type AddressList, type AddressProvince, type SavedAddress } from '@/components/website/account/addresses/addressTypes';
import { useAuth } from '@/contexts/AuthContext';
import apiClient from '@/lib/api-client';
import { card, choice } from './parts';

const SHOWN = 3;

type Props = {
  selected: number | null;
  /** Account fields still empty; the address form asks for names only while they are. */
  missing: string;
  busy: boolean;
  onSelect: (id: number) => void;
  /** An address was added, edited or deleted, so delivery has to be worked out again. */
  onChanged: () => void;
};

export default function AddressSection({ selected, missing, busy, onSelect, onChanged }: Props) {
  const t = useTranslations('common.checkoutShipping');
  const account = useTranslations('common.accountAddresses');
  const locale = useLocale();
  const { user, refreshUser } = useAuth();
  const endpoint = `/${locale}/v1/account`;
  const [book, setBook] = useState<AddressList>();
  const [locations, setLocations] = useState<AddressProvince[]>();
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [dialog, setDialog] = useState<{ address?: SavedAddress }>();

  const load = useCallback(() => {
    const options = { requiresAuth: true, disable401Redirect: true, cache: 'no-store' as const };
    setFailed(false);
    Promise.all([
      apiClient<{ data: AddressList }>(`${endpoint}/addresses`, options),
      apiClient<{ data: AddressProvince[] }>(`${endpoint}/address-locations`, { requiresAuth: true, disable401Redirect: true }),
    ]).then(([addresses, geography]) => {
      setBook(addresses.data);
      setLocations(geography.data);
    }).catch(() => setFailed(true));
  }, [endpoint]);
  useEffect(load, [load, missing]);

  async function remove(address: SavedAddress) {
    if (!window.confirm(account('confirmDelete'))) return;
    try {
      const result = await apiClient<{ data: AddressList }>(`${endpoint}/addresses/${address.id}`, { method: 'DELETE', requiresAuth: true });
      setBook(result.data);
      onChanged();
    } catch {
      setFailed(true);
    }
  }

  // The default comes first, the rest newest first.
  const ordered = book ? [...book.addresses].sort((a, b) => Number(b.is_default) - Number(a.is_default) || b.id - a.id) : [];
  const visible = all ? ordered : ordered.filter((address, index) => index < SHOWN || address.id === selected);

  return <Paper component="section" sx={card} aria-labelledby="shipping-address">
    <Stack gap={2}>
      <Typography id="shipping-address" component="h2" variant="h6" fontWeight={800}>{t('addressTitle')}</Typography>
      {failed && <Alert severity="error" action={<Button onClick={load}>{account('retry')}</Button>}>{account('error')}</Alert>}
      {!book || !locations ? !failed && <LinearProgress /> : <>
        {visible.map(address => {
          const province = locations.find(item => item.id === address.province_id);
          const city = province?.cities.find(item => item.id === address.city_id);
          const name = address.recipient_is_other ? address.recipient_name : user?.full_name;
          const phone = address.recipient_is_other ? address.recipient_phone : user?.phone;
          return <Box key={address.id} sx={{ ...choice(address.id === selected), p: 1 }}>
            <Stack component="label" direction="row" gap={1} sx={{ cursor: 'pointer' }}>
              <Radio name="address" checked={address.id === selected} disabled={busy} onChange={() => onSelect(address.id)} sx={{ alignSelf: 'flex-start' }} />
              <Stack gap={0.5} sx={{ minWidth: 0, flex: 1, overflowWrap: 'anywhere', py: 1 }}>
                {province && city && <Typography fontWeight={700}>{account('location', {
                  province: locationName(province, locale), city: locationName(city, locale),
                })}</Typography>}
                <Typography variant="body2">{address.address_line}</Typography>
                <Typography variant="body2" color="text.secondary">{account('recipientValue', { name: name ?? '' })} <bdi>{phone}</bdi></Typography>
              </Stack>
            </Stack>
            <Stack direction="row" justifyContent="flex-end">
              <Button size="small" variant="text" onClick={() => setDialog({ address })}>{account('edit')}</Button>
              <Button size="small" variant="text" color="error" onClick={() => void remove(address)}>{account('delete')}</Button>
            </Stack>
          </Box>;
        })}
        {visible.length < ordered.length && <Button variant="text" onClick={() => setAll(true)} sx={{ alignSelf: 'flex-start' }}>{t('showAll')}</Button>}
        <Button variant="outlined" startIcon={<Add />} onClick={() => setDialog({})} sx={{ alignSelf: 'flex-start' }}>{t('addAddress')}</Button>
      </>}
    </Stack>
    {dialog && book && locations && <AddressDialog address={dialog.address} locations={locations} requiredIdentity={book.required_identity}
      onClose={() => setDialog(undefined)} onSaved={({ address }) => {
        const added = !dialog.address;
        setDialog(undefined);
        load();
        void refreshUser();
        // A new address is chosen for this order right away (F-243).
        if (added) onSelect(address.id);
        else onChanged();
      }} />}
  </Paper>;
}
