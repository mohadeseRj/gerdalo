'use client';

import { useEffect, useState } from 'react';
import { Alert, Box, LinearProgress } from '@mui/material';
import { catalogDesignService, type CatalogDesign } from '@/services/catalogDesignService';
import { useTranslations } from "next-intl";

export default function CatalogDesignImage({ item, thumbnail = false }: { item: CatalogDesign; thumbnail?: boolean }) {
  const panelText = useTranslations("panel.catalogDesignImage");
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  const { id, version_id: version } = item;

  useEffect(() => {
    const request = new AbortController();
    let objectUrl = '';
    setUrl('');
    setFailed(false);
    catalogDesignService.preview(id, version, thumbnail, request.signal).then(blob => {
      if (!request.signal.aborted) {
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      }
    }).catch(() => { if (!request.signal.aborted) setFailed(true); });
    return () => {
      request.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [id, version, thumbnail]);

  return <Box sx={{ display: 'grid', placeItems: 'center', overflow: 'hidden', borderRadius: 1.5, bgcolor: 'action.hover',
    height: thumbnail ? 52 : { xs: 250, sm: 370 }, width: thumbnail ? 52 : '100%', flexShrink: 0 }}>
    {url && <Box component="img" src={url} alt={thumbnail ? '' : panelText("alt") + item.title}
      sx={{ width: '100%', height: '100%', minHeight: 0, objectFit: 'contain' }} />}
    {!thumbnail && !url && (failed
      ? <Alert severity="warning">{panelText("alert")}</Alert>
      : <LinearProgress aria-label={panelText("arialabel")} sx={{ width: '70%' }} />)}
  </Box>;
}
