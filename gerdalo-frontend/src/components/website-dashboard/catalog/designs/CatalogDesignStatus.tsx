import { Chip } from '@mui/material';
import type { DesignStatus } from '@/services/catalogDesignService';
import panelMessages from "@/dictionaries/fa/panel.json";

export const designStatusLabels: Record<DesignStatus, string> = {
  draft: panelMessages.catalogDesignStatus.draft, pending_review: panelMessages.catalogDesignStatus.pending_review, approved: panelMessages.catalogDesignStatus.approved, rejected: panelMessages.catalogDesignStatus.rejected, inactive: panelMessages.catalogDesignStatus.inactive,
};
const colors = { draft: 'default', pending_review: 'warning', approved: 'success', rejected: 'error', inactive: 'default' } as const;

export function CatalogDesignStatus({ status }: { status: DesignStatus }) {
  return <Chip size="small" label={designStatusLabels[status]} color={colors[status]} variant={status === 'inactive' ? 'outlined' : 'filled'} />;
}
