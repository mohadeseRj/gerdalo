import apiClient from '@/lib/api-client';
import { PageUrls } from '@/lib/pages';
import { designBlob } from './designerWorkflowService';

export const designStatuses = ['draft', 'pending_review', 'approved', 'rejected', 'inactive'] as const;
export type DesignStatus = typeof designStatuses[number];
export type DesignAction = 'approve' | 'reject' | 'settings' | 'deactivate' | 'reactivate';
type Choice = { id: number; name: string };
export type CatalogDesign = {
  id: number; version_id: number; title: string; designer: Choice; status: DesignStatus; created_at: string;
};
export type CatalogDesignDetail = CatalogDesign & {
  review_reason: string | null;
  share_toman: number | null;
  share_min_toman: number;
  share_max_toman: number;
  model_ids: number[];
  suggested_model_ids: number[];
  suggested_share_toman: number | null;
  models: Choice[];
  versions: { id: number; version: number }[];
};
export type CatalogDesignList = {
  items: CatalogDesign[]; total: number; counts: Record<DesignStatus, number>; designers: Choice[];
};

const base = '/v1/admin/catalog/designs';
const auth = { requiresAuth: true, cache: 'no-store' } as const;
const version = (designId: number, versionId: number) => base + `/${designId}/versions/${versionId}`;
export const catalogDesignPage = (designId: number, versionId: number) => PageUrls.WebsiteDashboard.CatalogDesigns + `${designId}/${versionId}/`;

export const catalogDesignService = {
  list: (filter: URLSearchParams, signal: AbortSignal) => apiClient<CatalogDesignList>(base + '?' + filter, { ...auth, signal }),
  show: (designId: number, versionId: number, signal?: AbortSignal) => apiClient<CatalogDesignDetail>(version(designId, versionId), { ...auth, signal }),
  preview: (designId: number, versionId: number, thumbnail: boolean, signal: AbortSignal) =>
    designBlob(version(designId, versionId) + '/preview' + (thumbnail ? '?thumbnail=1' : ''), signal),
  review: (item: CatalogDesign, action: DesignAction, fields: { model_ids?: number[]; share_toman?: number; reason?: string } = {}) =>
    apiClient(version(item.id, item.version_id) + '/' + action, { ...auth, method: 'POST', body: JSON.stringify(fields) }),
};
