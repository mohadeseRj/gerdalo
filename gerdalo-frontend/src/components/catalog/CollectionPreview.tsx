'use client';

import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { productImageUrl } from '@/lib/product-format';
import type { TaxonomyProduct } from '@/services/taxonomyService';

const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
const source = (path: string | null | undefined) => productImageUrl(path ?? null, api) ?? undefined;

/** What the page will show, from what is in the form now (F-451). */
export default function CollectionPreview({ name, description, image, products, direction, close }: {
  name: string; description: string; image: string | null; products: TaxonomyProduct[]; direction: string; close: () => void;
}) {
  const t = useTranslations('taxonomyPanel');
  const text = description.replace(/<[^>]*>/g, ' ').trim();
  return <Dialog open onClose={close} fullWidth maxWidth="md" aria-labelledby="collection-preview">
    <DialogTitle id="collection-preview">{t('preview')}</DialogTitle>
    <DialogContent>
      <Stack spacing={2} dir={direction} sx={{ overflowWrap: 'anywhere' }}>
        {image && <Box component="img" src={image.startsWith("blob:") ? image : source(image)} alt="" sx={{ width: '100%', maxHeight: 280, objectFit: 'cover' }} />}
        <Typography component="h3" variant="h5">{name || '—'}</Typography>
        {text && <Typography sx={{ whiteSpace: 'pre-line' }}>{text}</Typography>}
        <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' } }}>
          {products.map(product => <Box key={product.id} sx={{ minWidth: 0 }}>
            <Box sx={{ aspectRatio: '1', bgcolor: 'action.hover' }}>
              {product.main_image_url && <Box component="img" src={source(product.main_image_url)} alt=""
                sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
            </Box>
            <Typography variant="body2">{product.name}</Typography>
          </Box>)}
        </Box>
      </Stack>
    </DialogContent>
    <DialogActions><Button onClick={close}>{t('close')}</Button></DialogActions>
  </Dialog>;
}
