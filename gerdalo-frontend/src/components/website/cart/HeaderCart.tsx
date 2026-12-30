'use client';

import ShoppingBagOutlinedIcon from '@mui/icons-material/ShoppingBagOutlined';
import { Badge, Box, Button, IconButton, Paper, Stack, Typography, type SxProps, type Theme } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useCart } from '@/contexts/CartContext';
import { Link, usePathname } from '@/i18n/routing';
import { formatProductPrice } from '@/lib/product-format';
import { PageUrls } from '@/lib/pages';
import { LineImage, lineOptions, useMoney } from './parts';

/** The bag with the number of pieces in the cart. */
export function CartIcon() {
  const { cart } = useCart();
  const locale = useLocale();
  return <Badge color="primary" badgeContent={cart?.count ? formatProductPrice(cart.count, locale) : 0}>
    <ShoppingBagOutlinedIcon />
  </Badge>;
}

/** Desktop header: the icon opens the cart, hovering or focusing it shows a short preview. */
export default function HeaderCart({ sx }: { sx?: SxProps<Theme> }) {
  const t = useTranslations('common.shoppingCart');
  const header = useTranslations('common.website.header');
  const locale = useLocale();
  const money = useMoney();
  const pathname = usePathname();
  const { cart } = useCart();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);
  const lines = cart?.lines ?? [];

  return <Box sx={{ position: 'relative', display: { xs: 'none', lg: 'inline-flex' } }}
    onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)} onFocus={() => setOpen(true)}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={event => { if (event.key === 'Escape') setOpen(false); }}>
    <IconButton component={Link} prefetch={false} href={PageUrls.Website.Cart}
      aria-label={cart?.count ? t('count', { count: formatProductPrice(cart.count, locale) }) : header('cart')} sx={sx}>
      <CartIcon />
    </IconButton>
    {open && !pathname.startsWith('/cart') && <Box sx={{ position: 'absolute', insetInlineEnd: 0, top: '100%', pt: 1, zIndex: 1300 }}>
      <Paper sx={{ width: 320, p: 2, border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)' }}>
        <Stack gap={1.5}>
          {lines.length ? <>
            <Stack gap={1.5} sx={{ maxHeight: 280, overflowY: 'auto' }}>
              {lines.map(line => <Stack key={line.id} direction="row" gap={1.5} alignItems="center">
                <LineImage line={line} size={56} />
                <Stack sx={{ minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={700} noWrap>{line.name}</Typography>
                  <Typography variant="caption" color="text.secondary" noWrap>{lineOptions(line, locale)} × {formatProductPrice(line.quantity, locale)}</Typography>
                  <Typography variant="caption">{line.total === undefined ? t(line.problem ?? 'sold_out') : money(line.total)}</Typography>
                </Stack>
              </Stack>)}
            </Stack>
            <Stack direction="row" justifyContent="space-between">
              <Typography fontWeight={800}>{t('total')}</Typography><Typography fontWeight={800}>{money(cart!.summary.payable)}</Typography>
            </Stack>
          </> : <Typography variant="body2">{t('empty')}</Typography>}
          <Button component={Link} prefetch={false} href={PageUrls.Website.Cart} variant="contained">{t('view')}</Button>
        </Stack>
      </Paper>
    </Box>}
  </Box>;
}
