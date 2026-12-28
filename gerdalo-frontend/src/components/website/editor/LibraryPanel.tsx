import { useState } from 'react';
import { Box, Button, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { layer, textLayer, type Layer, type Tool } from '@/lib/editor';
import { api, categories, symbols } from './library';
import type { Workspace } from './useDesign';

export function LibraryPanel({ kind, tools, work, onAdd }: {
  kind: 'text' | 'graphic' | 'template'; tools: Tool[]; work: Workspace; onAdd: (items: Layer[]) => void;
}) {
  const t = useTranslations('common.editor');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string[]>([]);
  const name = (item: Tool) => item.icon && item.kind === 'graphic' ? t(item.icon) : locale === 'fa' ? item.fa : item.en ?? '';
  const choices = tools.filter(tool => tool.kind === kind && name(tool) &&
    [name(tool), tool.keywords, tool.category && t(tool.category)].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  function graphic(item: Tool): Layer {
    const symbol = symbols[item.icon ?? ''];
    const base = layer('graphic', name(item), work.area);
    if (item.asset) return { ...base, src: api + item.asset };
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d')!;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '390px sans-serif';
    ctx.fillText(symbol, 256, 256);
    return { ...base, src: canvas.toDataURL(), color: item.accent ?? (['heart', 'star', 'flower', 'sun'].includes(item.icon ?? '') ? '#cf3553' : undefined) };
  }
  function insert(item: Tool) {
    if (kind === 'graphic') return onAdd([graphic(item)]);
    const text = textLayer(name(item), locale, work.area, item.arc);
    if (kind === 'text') {
      if (item.id === -2) text.weight = 400;
      return onAdd([text]);
    }
    const icon = graphic(item);
    onAdd([{ ...icon, width: icon.width * .42, height: icon.height * .42, y: .32 },
      { ...text, y: .69, color: item.accent ?? text.color, height: Math.min(text.height, .32) }]);
  }
  function list(group: string) {
    const items = choices.filter(item => !group || item.category === group);
    if (!items.length) return null;
    const more = expanded.includes(group);
    return <Stack key={group} gap={1}>
      {group && <Typography variant="subtitle2">{t(group)}</Typography>}
      <Box sx={{ display: 'grid', gridTemplateColumns: kind === 'graphic' ? 'repeat(3,minmax(0,1fr))' : '1fr', gap: 1 }}>
        {items.slice(0, !group || more ? items.length : 3).map(item =>
          <Button key={item.id} variant="soft" onClick={() => insert(item)} aria-label={name(item)}
            sx={{ minHeight: 52, overflowWrap: 'anywhere', fontSize: kind === 'graphic' ? 28 : 16 }}>
            {item.asset ? <Box component="img" src={api + item.asset} alt={name(item)} sx={{ width: 44, height: 44, objectFit: 'contain' }} />
              : <>{item.icon && symbols[item.icon]} {kind !== 'graphic' && name(item)}</>}
          </Button>)}
      </Box>
      {group && items.length > 3 && !more && <Button onClick={() => setExpanded([...expanded, group])}>{t('showMore')}</Button>}
    </Stack>;
  }
  return <Stack gap={2}>
    {kind === 'text' && <TextField autoFocus label={t('write')} slotProps={{ htmlInput: { dir: 'auto', maxLength: 100 } }}
      onChange={e => { if (e.target.value.trim()) onAdd([textLayer(e.target.value, locale, work.area)]); }} />}
    {kind === 'graphic' && <>
      <TextField label={t('search')} value={query} onChange={e => setQuery(e.target.value)} />
      <Stack direction="row" flexWrap="wrap">
        {['heart', 'cake', 'flower', 'cat'].map(key => <Button key={key} onClick={() => setQuery(t(key))}>{t(key)}</Button>)}
      </Stack>
    </>}
    {kind === 'graphic' ? categories.map(list) : list('')}
    {!choices.length && <Typography>{t('empty')}</Typography>}
  </Stack>;
}
