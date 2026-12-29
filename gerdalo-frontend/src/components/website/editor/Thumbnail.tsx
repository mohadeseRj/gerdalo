'use client';

import { Box } from '@mui/material';
import { useEffect, useState } from 'react';
import { fileUrl, type Project } from './projects';

/** The first picture of a saved design; its file is private to the owner. */
export function Thumbnail({ project }: { project: Project }) {
  const [url, setUrl] = useState('');
  const hash = project.snapshot?.items.flatMap(item => item.pages.flat())[0]?.asset;
  useEffect(() => {
    if (!hash) return;
    let active = true;
    let src = '';
    fileUrl(project.id, hash).then(value => {
      src = value;
      if (active) setUrl(value);
      else URL.revokeObjectURL(value);
    }).catch(() => setUrl(''));
    return () => { active = false; if (src) URL.revokeObjectURL(src); };
  }, [project.id, hash]);
  return <Box sx={{ width: 92, height: 92, flexShrink: 0, bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)' }}>
    {url && <Box component="img" src={url} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
  </Box>;
}
