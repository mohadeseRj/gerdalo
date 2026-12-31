'use client';

import styles from './ProductDetail.module.css';
import { MenuItem, Select, Box, Button, Dialog, DialogContent, DialogTitle, Stack, ToggleButton, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { productImageUrl, swatchColor } from '@/lib/product-format';
import { orderable, type Choosable, type Selection } from '@/lib/variant-choice';

/** Parts shared by the ready and raw product pages. */
export const panel = { border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-card)' };
export const prose = {
  whiteSpace: 'pre-wrap', '& p + p': { mt: 1.5 }, '& :is(ul, ol)': { ps: 3, my: 1 }, '& ul': { listStyleType: 'disc' },
  '& ol': { listStyleType: 'decimal' }, '& a': { textDecoration: 'underline' },
};

type Entry = { key: string; label: string };

export function VariantOptions<T extends Choosable>({ variants, current, colors, sizes, models, choose, sizeGuide, onSizeGuide, detail = false }: {
  variants: T[]; current: T; colors: (Entry & { swatch: string })[]; sizes: Entry[]; models: string[];
  choose: (field: keyof Selection, value: string) => void; sizeGuide: boolean; detail?: boolean; onSizeGuide: () => void;
}) {
  const t = useTranslations('common.productDetail');
  const color = colors.find(item => item.key === current.color);
  const group = detail ? { pt: 1.5, borderTop: '1px solid var(--directory-line)' } : undefined;
  const options = (field: 'size' | 'model', entries: Entry[], extra?: ReactNode) => <Stack spacing={1} sx={group}>
    <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
      <Typography variant="subtitle2">{t(field)}{entries.length === 1 ? `: ${entries[0].label}` : ''}</Typography>
      {extra}
    </Stack>
    {entries.length > 1 && <Stack direction="row" gap={1} flexWrap="wrap" role="group" aria-label={t(field)}>
      {entries.map(entry => {
        const possible = orderable(variants, current, field, entry.key);
        return <ToggleButton className={detail ? styles.option : undefined} key={entry.key} value={entry.key} size="small" selected={current[field] === entry.key}
          onClick={() => choose(field, entry.key)} aria-label={possible ? entry.label : `${entry.label} (${t('unavailable')})`}
          sx={{
            minWidth: 48, textTransform: 'none', textDecoration: possible ? 'none' : 'line-through',
            color: possible ? 'text.primary' : 'text.disabled',
          }}>
          {entry.label}
        </ToggleButton>;
      })}
    </Stack>}
  </Stack>;
  const guideButton = sizeGuide && <Button size="small" variant="text" onClick={onSizeGuide}>{t('sizeGuide')}</Button>;

  return <>
    {colors.length > 0 && <Stack spacing={1} sx={group}>
      <Typography variant="subtitle2">{colors.length === 1 ? `${t('color')}: ${colors[0].label}` : t('chooseColor', { name: color?.label ?? '' })}</Typography>
      {(detail || colors.length > 1) && <Stack direction="row" gap={1} flexWrap="wrap" role="group" aria-label={t('color')}>
        {colors.map(item => {
          const possible = orderable(variants, current, 'color', item.key);
          return <Tooltip key={item.key} title={item.label}>
            <ToggleButton className={detail ? [styles.option, styles.swatch].join(' ') : undefined}
              value={item.key} size="small" selected={current.color === item.key} onClick={() => choose('color', item.key)}
              aria-label={possible ? item.label : `${item.label} (${t('unavailable')})`} sx={{ gap: 1, textTransform: 'none', minHeight: 44, minWidth: 44, borderRadius: 'var(--radius-pill)' }}>
              <Box component="span" aria-hidden="true" sx={{ width: 24, height: 24, borderRadius: '50%', border: '1px solid var(--ink-400)', bgcolor: swatchColor(item.label, item.swatch), position: 'relative', overflow: 'hidden',
                ...(!possible && { '&::after': { content: '""', position: 'absolute', left: '-20%', right: '-20%', top: 'calc(50% - 1px)', borderTop: '2px solid var(--ink-900)', transform: 'rotate(-45deg)' } }) }} />
              {!detail && <Box component="span" sx={{ display: { md: 'none' }, textDecoration: possible ? 'none' : 'line-through' }}>{item.label}</Box>}
            </ToggleButton>
          </Tooltip>;
        })}
      </Stack>}
    </Stack>}
    {sizes.length > 0 ? options('size', sizes, guideButton) : sizeGuide && <Button variant="text" onClick={onSizeGuide} sx={{ alignSelf: 'flex-start' }}>{t('sizeGuide')}</Button>}
    {models.length > 0 && (detail ? <Stack spacing={0.75} sx={group}>
      <Typography variant="subtitle2" id="product-model-label">{t('model')}</Typography>
      <Select size="small" fullWidth labelId="product-model-label" className={styles.model}
        value={current.model ?? ''} displayEmpty onChange={event => choose('model', event.target.value)}>
        {models.map(model => <MenuItem key={model} value={model}
          sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere',
            textDecoration: orderable(variants, current, 'model', model) ? 'none' : 'line-through' }}>
          {model}
        </MenuItem>)}
      </Select>
    </Stack> : options('model', models.map(model => ({ key: model, label: model }))))}
  </>;
}

export function SizeGuide({ open, guide, onClose }: { open: boolean; guide: { text: string; image: string | null } | null; onClose: () => void }) {
  const t = useTranslations('common.productDetail');
  return <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
    <DialogTitle>{t('sizeGuide')}</DialogTitle>
    <DialogContent>
      {guide?.text && <Typography sx={{ whiteSpace: 'pre-wrap', mb: 2 }}>{guide.text}</Typography>}
      {guide?.image && <Box component="img" alt={t('sizeGuide')} sx={{ width: '100%' }}
        src={productImageUrl(guide.image, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api') ?? undefined} />}
      <Button onClick={onClose}>{t('close')}</Button>
    </DialogContent>
  </Dialog>;
}

export function SectionLinks({ sections }: { sections: { id: string; label: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.find(entry => entry.isIntersecting);
      if (visible) setActive(visible.target.id);
    }, { rootMargin: '-140px 0px -60% 0px' });
    sections.forEach(section => { const element = document.getElementById(section.id); if (element) observer.observe(element); });
    return () => observer.disconnect();
  }, [sections.map(section => section.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{sections.map(section => <Button key={section.id} href={'#' + section.id} variant={active === section.id ? 'contained' : 'text'}
    aria-current={active === section.id ? 'location' : undefined} sx={{ flexShrink: 0 }}>{section.label}</Button>)}</>;
}

export function Expandable({ children, more, less }: { children: ReactNode; more: string; less: string }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (body.current) setLong(body.current.scrollHeight > 180); }, []);
  return <>
    <Box ref={body} sx={{ overflow: 'hidden', maxHeight: open ? 'none' : 160, overflowWrap: 'anywhere' }}>{children}</Box>
    {long && <Button variant="text" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? less : more}</Button>}
  </>;
}
