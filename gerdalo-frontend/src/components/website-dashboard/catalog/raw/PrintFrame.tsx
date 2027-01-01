import { useRef, useState, type PointerEvent } from 'react';
import { Box, Typography } from '@mui/material';
import { productImageUrl } from '@/lib/product-format';
import type { RawArea } from '@/services/rawCatalogService';
import { useTranslations } from "next-intl";

type Frame = NonNullable<RawArea['frame']>;

export default function PrintFrame({ photo, frame, disabled, onChange }: {
  photo?: string | null;
  frame?: Frame;
  disabled: boolean;
  onChange: (frame: Frame) => void;
}) {
  const panelText = useTranslations("panel.printFrame");
  const start = useRef<{ x: number; y: number } | null>(null);
  const [preview, setPreview] = useState<Frame>();
  const current = preview ?? frame;
  if (!photo) return <Typography>{panelText("typography")}</Typography>;

  function point(event: PointerEvent<HTMLElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.max(0, Math.min(1, n));
    return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
  }

  return <Box sx={{ maxWidth: 480 }}>
    <Typography>{panelText("typography2")}</Typography>
    <Box sx={{ position: 'relative', touchAction: 'none', cursor: 'crosshair' }}
      onPointerDown={event => {
        if (disabled) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        start.current = point(event);
      }}
      onPointerMove={event => {
        if (!start.current) return;
        const end = point(event);
        const { x, y } = start.current;
        setPreview({ x: Math.min(x, end.x), y: Math.min(y, end.y), width: Math.abs(x - end.x), height: Math.abs(y - end.y) });
      }}
      onPointerUp={() => {
        if (preview?.width && preview.height) onChange(preview);
        start.current = null;
        setPreview(undefined);
      }}
      onPointerCancel={() => { start.current = null; setPreview(undefined); }}>
      <Box component="img" draggable={false} src={productImageUrl(photo, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api')}
        alt={panelText("alt")} sx={{ width: '100%', display: 'block' }} />
      {current && <Box sx={{
        position: 'absolute', pointerEvents: 'none', border: '2px solid', borderColor: 'primary.main',
        left: current.x * 100 + '%', top: current.y * 100 + '%', width: current.width * 100 + '%', height: current.height * 100 + '%',
      }} />}
    </Box>
  </Box>;
}
