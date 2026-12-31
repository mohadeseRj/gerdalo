import { useState, useEffect } from 'react';
import { Alert, Stack, Typography } from '@mui/material';
import apiClient from '@/lib/api-client';
import { adminEndpoint, auth, type Fields } from '@/services/sellerService';
import { PrivatePicture } from '@/components/website/designers/SellerFiles';
import type { AddressProvince } from '@/components/website/account/addresses/addressTypes';
import fa from '@/dictionaries/fa/common.json';

export default function SellerReview({ id }: { id: number }) {
  const [values, setValues] = useState<Fields>();
  const [locations, setLocations] = useState<AddressProvince[]>([]);
  const [error, setError] = useState(false);
  const url = adminEndpoint + '/' + id + '/application';
  useEffect(() => {
    const controller = new AbortController();
    apiClient<Fields>(url, { ...auth, signal: controller.signal }).then(setValues).catch(() => {
      if (!controller.signal.aborted) setError(true);
    });
    return () => controller.abort();
  }, [url]);
  useEffect(() => {
    apiClient<{ data: AddressProvince[] }>(adminEndpoint + '/locations', auth).then(d => setLocations(d.data)).catch(() => setLocations([]));
  }, []);
  if (error) return <Alert severity="error">دریافت اطلاعات درخواست انجام نشد.</Alert>;
  if (!values) return <Typography>در حال دریافت اطلاعات</Typography>;
  const province = locations.find(item => item.id === Number(values.province_id));
  function display(key: string, value: Fields[string]) {
    if (key === 'province_id') return province?.name ?? value;
    if (key === 'city_id') return province?.cities.find(c => c.id === Number(value))?.name ?? value;
    if (key === 'document') return value === 'birth' ? fa.seller.birthID : fa.seller.cardID;
    if (Array.isArray(value)) return value.map(item => fa.seller[item as keyof typeof fa.seller] ?? item).join(' · ');
    if (typeof value === 'boolean') return value ? 'بله' : 'خیر';
    return typeof value === 'string' && Object.hasOwn(fa.seller, value) ? String(fa.seller[value as keyof typeof fa.seller]) : value;
  }
  return <Stack gap={1.5}>
    {values.bank_restricted && <Alert severity="warning">مجوز مشاهدهٔ اطلاعات بانکی ندارید.</Alert>}
    {!values.identity_file && <Alert severity="warning">مجوز مشاهدهٔ مدرک هویتی ندارید.</Alert>}
    {Object.entries(values).map(([key, value]) => {
      if (!value || key === 'bank_restricted') return null;
      const label = key === 'identity_file' && values.document === 'card' ? fa.seller.identityFront : key === 'accepted_at' ? 'زمان پذیرش قوانین' : fa.seller[key as keyof typeof fa.seller] ?? key;
      if (['avatar', 'identity_file', 'identity_back_file', 'sample_files'].includes(key)) {
        const ids = Array.isArray(value) ? value : [String(value)];
        return <Stack key={key} gap={1}><Typography>{String(label)}</Typography>
          {ids.map(file => <PrivatePicture key={file} path={url + '/' + file} />)}
        </Stack>;
      }
      return <Typography key={key} sx={{ overflowWrap: 'anywhere' }}><b>{String(label)}</b> · <bdi>{display(key, value)}</bdi></Typography>;
    })}
  </Stack>;
}
