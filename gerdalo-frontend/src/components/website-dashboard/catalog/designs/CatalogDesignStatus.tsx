import { Chip } from '@mui/material';
import type { DesignStatus } from '@/services/catalogDesignService';

export const designStatusLabels: Record<DesignStatus, string> = {
  draft: 'پیش‌نویس', pending_review: 'در انتظار تأیید', approved: 'تأییدشده', rejected: 'ردشده', inactive: 'غیرفعال',
};
const colors = { draft: 'default', pending_review: 'warning', approved: 'success', rejected: 'error', inactive: 'default' } as const;

export function CatalogDesignStatus({ status }: { status: DesignStatus }) {
  return <Chip size="small" label={designStatusLabels[status]} color={colors[status]} variant={status === 'inactive' ? 'outlined' : 'filled'} />;
}
