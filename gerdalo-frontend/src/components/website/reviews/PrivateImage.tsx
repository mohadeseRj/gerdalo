"use client";

import { Box } from '@mui/material';
import { useEffect, useState } from 'react';
import { reviewService } from '@/services/reviewService';

/** A review picture that is not public yet. */
export default function PrivateImage({ path, alt, size = 72 }: { path: string; alt: string; size?: number }) {
  const [src, setSrc] = useState<string>();
  useEffect(() => {
    const abort = new AbortController();
    let address = '';
    setSrc(undefined);
    reviewService.privateImage(path, abort.signal).then(value => {
      address = value;
      if (abort.signal.aborted) URL.revokeObjectURL(value);
      else setSrc(value);
    }).catch(() => {});
    return () => { abort.abort(); if (address) URL.revokeObjectURL(address); };
  }, [path]);

  return <Box component={src ? 'img' : 'span'} src={src} alt={alt}
    sx={{ display: 'block', width: size, height: size, flexShrink: 0, objectFit: 'cover', bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)' }} />;
}
