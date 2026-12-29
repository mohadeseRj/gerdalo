'use client';

import { Box } from '@mui/material';
import { useEffect, useState } from 'react';
import { accountOrders } from '@/services/accountOrdersService';
import { useOrderFormat } from './useOrderFormat';

/** The buyer's own design as it was ordered; a private picture fetched with the signed-in token. */
export default function OrderPreview({ order, line, page, alt, size = 140 }: { order: number; line: number; page: number; alt: string; size?: number }) {
  const { locale } = useOrderFormat();
  const [source, setSource] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    let url = '';
    accountOrders.preview(locale, order, line, page, abort.signal).then(value => {
      url = value;
      if (abort.signal.aborted) URL.revokeObjectURL(value);
      else setSource(value);
    }).catch(() => undefined);
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [locale, order, line, page]);

  return source ? <Box component="img" src={source} alt={alt}
    sx={{ width: size, height: size, objectFit: 'contain', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)' }} /> : null;
}
