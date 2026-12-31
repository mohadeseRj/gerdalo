import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, Paper, Stack, Typography } from '@mui/material';
import Add from '@mui/icons-material/Add';
import { useLocale, useTranslations } from 'next-intl';
import { useAuth } from '@/contexts/AuthContext';
import apiClient from '@/lib/api-client';
import { auth, type Fields } from '@/services/sellerService';
import AddressDialog from '../account/addresses/AddressDialog';
import { formatAddressLine, locationName, type AddressList, type AddressProvince, type SavedAddress } from '../account/addresses/addressTypes';

type Props = {
  fields: Fields;
  locations: AddressProvince[];
  error: (key: string) => string | undefined;
  busy: boolean;
  onSelect: (address: SavedAddress) => void;
};

export default function SellerAddress({ fields, locations, error, busy, onSelect }: Props) {
  const t = useTranslations('common.seller');
  const account = useTranslations('common.accountAddresses');
  const locale = useLocale();
  const { refreshUser } = useAuth();
  const [book, setBook] = useState<AddressList>();
  const [dialog, setDialog] = useState<'choose' | 'create' | 'loading' | 'error' | null>(
    fields.address_line ? null : 'loading',
  );
  const [selected, setSelected] = useState<SavedAddress>();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const restoring = !dialog && !book && !!fields.address_line;
    if (dialog !== 'loading' && !restoring) return;
    const controller = new AbortController();
    apiClient<{ data: AddressList }>(`/${locale}/v1/account/addresses`, { ...auth, signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        setBook(data);
        if (restoring) {
          const matches = data.addresses.filter(address =>
            address.province_id === Number(fields.province_id) && address.city_id === Number(fields.city_id)
            && address.address_line === fields.address_line && address.postal_code === fields.postal_code);
          if (matches.length === 1) setSelected(matches[0]);
          return;
        }
        setDialog(data.addresses.length ? 'choose' : 'create');
      })
      .catch(() => { if (!controller.signal.aborted && !restoring) setDialog('error'); });
    return () => controller.abort();
  }, [dialog, locale, book, fields.address_line, fields.city_id, fields.postal_code, fields.province_id]);

  function choose(address: SavedAddress, created = false) {
    setSelected(address);
    setSaved(created);
    onSelect(address);
    setDialog(null);
  }

  function details(address: Fields | SavedAddress, line: string) {
    const province = locations.find(item => item.id === Number(address.province_id));
    const city = province?.cities.find(item => item.id === Number(address.city_id));
    return <Stack gap={0.5} sx={{ overflowWrap: 'anywhere', textAlign: 'start' }}>
      {province && city && <Typography fontWeight={600}>{account('location', {
        province: locationName(province, locale), city: locationName(city, locale),
      })}</Typography>}
      <Typography sx={{ whiteSpace: 'pre-wrap' }}>{line}</Typography>
      <Typography variant="body2" color="text.secondary">{t('postal_code')} <bdi>{String(address.postal_code ?? '')}</bdi></Typography>
    </Stack>;
  }

  const current = selected ?? fields;
  const line = selected ? formatAddressLine(selected, locale, account) : String(fields.address_line ?? '');
  const problem = ['province_id', 'city_id', 'address_line', 'postal_code'].map(error).find(Boolean);
  return <Stack id="address_line" gap={1.5}>
    {current.address_line && <Paper variant="outlined" sx={{ p: 2 }}>{details(current, line)}</Paper>}
    {problem && <Alert severity="error">{problem}</Alert>}
    {saved && <Alert severity="success">{account('saved')}</Alert>}
    <Button variant="outlined" disabled={busy} sx={{ alignSelf: 'start' }} onClick={() => setDialog('loading')}>
      {t(current.address_line ? 'changeAddress' : 'chooseAddress')}
    </Button>
    {dialog && dialog !== 'create' && <Dialog open fullWidth maxWidth="sm" onClose={() => setDialog(null)}
      aria-labelledby="seller-address-title">
      <DialogTitle id="seller-address-title">{t('chooseAddress')}</DialogTitle>
      <DialogContent dividers>
        <Stack gap={1.5}>
          {dialog === 'loading' && <Typography role="status">{account('loading')}</Typography>}
          {dialog === 'error' && <Alert severity="error" action={<Button onClick={() => setDialog('loading')}>
            {account('retry')}
          </Button>}>{account('error')}</Alert>}
          {dialog === 'choose' && book?.addresses.map(address => (
            <Button key={address.id} variant="outlined" onClick={() => choose(address)}
              sx={{ justifyContent: 'flex-start', borderRadius: 'var(--radius-md)', p: 2 }}>
              {details(address, formatAddressLine(address, locale, account))}
            </Button>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setDialog(null)}>{account('cancel')}</Button>
        {dialog === 'choose' && <Button variant="contained" startIcon={<Add />} onClick={() => setDialog('create')}>
          {t('newAddress')}
        </Button>}
      </DialogActions>
    </Dialog>}
    {dialog === 'create' && book && <AddressDialog locations={locations} requiredIdentity={book.required_identity}
      onClose={() => setDialog(book.addresses.length ? 'choose' : null)}
      onSaved={({ address }) => {
        choose(address, true);
        void refreshUser();
      }} />}
  </Stack>;
}
