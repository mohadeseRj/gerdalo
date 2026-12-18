'use client';

import { useState } from 'react';
import { Box, Container, Paper, Stack, ToggleButton, Typography } from '@mui/material';
import { productImageUrl } from '@/lib/product-format';
import type { PublicRawItem } from '@/services/rawCatalogService';

export default function RawProductView({ item, locale }: { item: PublicRawItem; locale: string }) {
  const [selected, setSelected] = useState<string | null>(null);
  const color = item.colors.find(option => option.key === selected);
  const photo = color?.photo || item.photo;
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  return <Container maxWidth="lg" sx={{ py: { xs: 3, md: 6 } }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: { xs: 3, md: 5 } }}>
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', bgcolor: 'action.hover' }}>
        <Box component="img" key={photo} src={productImageUrl(photo, api)} alt={color?.photo ? item.name + ' · ' + color.label : item.name}
          sx={{ width: '100%', aspectRatio: '1', objectFit: 'contain', display: 'block' }}
          onError={event => {
            const fallback = productImageUrl(item.photo, api);
            if (photo !== item.photo && fallback && event.currentTarget.src !== fallback) {
              event.currentTarget.alt = item.name;
              event.currentTarget.src = fallback;
            }
          }} />
      </Paper>
      <Stack gap={2.5} justifyContent="center">
        <Typography variant="h4" component="h1">{item.name}</Typography>
        <Typography color="text.secondary" sx={{ whiteSpace: 'pre-line' }}>{item.description}</Typography>
        {item.colors.length > 0 && <Stack gap={1}>
          <Typography variant="subtitle2">{locale === 'fa' ? 'رنگ' : 'Color'}</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {item.colors.map(option => <ToggleButton key={option.key} value={option.key} selected={selected === option.key}
              onClick={() => setSelected(value => value === option.key ? null : option.key)}
              size="small" sx={{ gap: 1, textTransform: 'none' }}>
              <Box component="span" aria-hidden="true" sx={{ width: 18, height: 18, borderRadius: '50%', bgcolor: option.swatch, border: '1px solid', borderColor: 'divider' }} />
              {option.label}
            </ToggleButton>)}
          </Stack>
        </Stack>}
      </Stack>
    </Box>
  </Container>;
}
