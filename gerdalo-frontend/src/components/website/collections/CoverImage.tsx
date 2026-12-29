'use client';

import { useEffect, useRef, useState } from 'react';
import { Box } from '@mui/material';
import { productImageUrl } from '@/lib/product-format';

const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

/** A missing or broken cover gives way to the first product's picture (F-454). */
export default function CoverImage({ cover, fallback, alt = '', eager = false }: {
  cover: string | null; fallback: string | null; alt?: string; eager?: boolean;
}) {
  const sources = [cover, fallback].map(path => productImageUrl(path, api)).filter((url): url is string => !!url);
  const [broken, setBroken] = useState(0);
  const image = useRef<HTMLImageElement>(null);
  const source = sources[broken];

  // A picture that failed before the page became interactive sends no error event.
  useEffect(() => {
    const element = image.current;
    if (element?.complete && !element.naturalWidth) setBroken(count => count + 1);
  }, [source]);

  if (!source) return null;
  return <Box component="img" ref={image} src={source} alt={alt} loading={eager ? 'eager' : 'lazy'}
    onError={() => setBroken(count => count + 1)}
    style={{ width: '100%', height: '100%' }} sx={{ objectFit: 'cover', display: 'block' }} />;
}
