'use client';

import { closestCenter, DndContext, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import DragIndicatorIcon from '@mui/icons-material/DragIndicator';
import { Box, Button, IconButton, Stack, Typography } from '@mui/material';
import { useId } from 'react';
import { useTranslations } from 'next-intl';
import { productImageUrl } from '@/lib/product-format';

const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
type Item = { id: number; name: string; main_image_url?: string | null };

/** A list ordered by dragging, with buttons for the same moves. */
export default function SortableProducts<T extends Item>({ items, onChange, disabled, removable = true }: {
  items: T[]; onChange: (items: T[]) => void; disabled?: boolean; removable?: boolean;
}) {
  const id = useId();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  function drop({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    onChange(arrayMove(items, items.findIndex(row => row.id === active.id), items.findIndex(row => row.id === over.id)));
  }
  return <DndContext id={id} sensors={sensors} collisionDetection={closestCenter} onDragEnd={drop}>
    <SortableContext items={items.map(row => row.id)} strategy={verticalListSortingStrategy}>
      <Stack component="ol" spacing={1} sx={{ m: 0, p: 0, listStyle: 'none' }}>
        {items.map((item, index) => <Row key={item.id} item={item} disabled={disabled}
          move={[-1, 1].map(step => index + step < 0 || index + step >= items.length
            ? undefined : () => onChange(arrayMove(items, index, index + step)))}
          remove={removable ? () => onChange(items.filter(row => row.id !== item.id)) : undefined} />)}
      </Stack>
    </SortableContext>
  </DndContext>;
}

function Row({ item, disabled, move, remove }: {
  item: Item; disabled?: boolean; move: ((() => void) | undefined)[]; remove?: () => void;
}) {
  const t = useTranslations('taxonomyPanel');
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled });
  const image = productImageUrl(item.main_image_url ?? null, api);
  return <Stack component="li" ref={setNodeRef} direction="row" gap={1} alignItems="center" sx={{
    transform: CSS.Translate.toString(transform), transition, position: 'relative', zIndex: isDragging ? 1 : 0,
    bgcolor: 'background.paper', border: 1, borderColor: 'divider', borderRadius: 'var(--radius-sm)', p: 1,
  }}>
    <IconButton ref={setActivatorNodeRef} {...attributes} {...listeners} disabled={disabled} size="small"
      aria-label={t('drag', { name: item.name })} sx={{ cursor: 'grab', touchAction: 'none' }}>
      <DragIndicatorIcon fontSize="small" />
    </IconButton>
    {image && <Box component="img" src={image} alt="" sx={{ width: 44, height: 44, objectFit: 'cover', flex: 'none' }} />}
    <Typography sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{item.name}</Typography>
    {([0, 1] as const).map(direction => <Button key={direction} size="small" sx={{ minWidth: 32 }}
      aria-label={t(direction === 0 ? 'up' : 'down', { name: item.name })} disabled={disabled || !move[direction]}
      onClick={move[direction]}>{direction === 0 ? '↑' : '↓'}</Button>)}
    {remove && <Button size="small" color="error" sx={{ minWidth: 40 }} disabled={disabled}
      aria-label={t('removeProduct', { name: item.name })} onClick={remove}>{t('delete')}</Button>}
  </Stack>;
}
