'use client';

import { useEffect, useState } from 'react';
import { IconButton, Snackbar, Tooltip } from '@mui/material';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import { useLocale, useTranslations } from 'next-intl';

const api = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api').replace(/\/$/, '');

/** Share button, and one view per visitor session for the designer's figures (F-346). */
export default function CollectionActions({ id, name }: { id: number; name: string }) {
  const t = useTranslations('taxonomy');
  const locale = useLocale();
  const [message, setMessage] = useState<string>();

  useEffect(() => {
    const key = `collection-viewed:${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { /* A blocked storage only counts the visit again. */ }
    void fetch(`${api}/v1/collection-views?locale=${locale}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ id }),
    }).catch(() => undefined);
  }, [id, locale]);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ title: name, url });
      else { await navigator.clipboard.writeText(url); setMessage(t('copied')); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage(t('copyFailed'));
    }
  }

  return <>
    <Tooltip title={t('share')}>
      <IconButton aria-label={t('share')} onClick={share} sx={{ border: '1px solid var(--line)' }}>
        <ShareOutlinedIcon fontSize="small" />
      </IconButton>
    </Tooltip>
    <Snackbar open={!!message} message={message} autoHideDuration={3000} onClose={() => setMessage(undefined)} />
  </>;
}
