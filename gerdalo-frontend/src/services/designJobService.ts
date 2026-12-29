import apiClient from "@/lib/api-client";
import { designerEndpoint } from "@/services/designerService";

export const designOrdersEndpoint = "/v1/admin/design-orders";
export const studioJobsEndpoint = designerEndpoint + "/jobs";

export const jobColumns = ["contact", "coordination", "assigned", "designing", "review", "approved"] as const;
export type JobColumn = typeof jobColumns[number];
export type JobCard = {
  order: number; job: number; urgent: boolean; status: string; product: string; designer: string | null;
  deadline: string | null; changes: boolean; questions: number;
};

export type Area = { safe_margin_mm: number; index: number; name: string; width_mm: number; height_mm: number };
export type Assignment = {
  id: number; designer_id: number; designer: string; fee: number | null; status: string; reason: string | null; accepted: boolean;
  deadline: string; answer_due: string; created_at: string;
};
export type Tick = { at: string; by: string | null } | null;
export type AdminVersion = {
  id: number; number: number; designer: string | null; note: string | null; comment: string | null; created_at: string;
  files: { place: number; name: string; ppi: number; low: boolean }[]; client: Tick; print: Tick;
};
export type AdminJob = {
  id: number; state: string; revision: number; product: string; pack: string;
  items: { color: string | null; size: string | null; quantity: number }[];
  areas: Area[]; places: number[]; contact_result: string | null; brief: string | null;
  settled_outside: boolean; dropped_reason: string | null; references: number[];
  assignments: Assignment[]; versions: AdminVersion[];
  questions: { id: number; question: string; answer: string | null; by: string | null; at: string }[];
};
export type DesignOrderDetail = {
  id: number; status: string; urgent: boolean; stage: string | null; open: boolean; waits: boolean;
  contact: { phone: string; messenger: string; handle: string } | null;
  buyer: { name: string; phone: string | null };
  jobs: AdminJob[];
  designers: { id: number; name: string; specialties: string | string[] | null; open: number }[];
  can: { update: boolean; approve: boolean };
};

export type StudioStatus = "new" | "designing" | "review" | "changes" | "approved" | "closed" | "reassigned" | "rejected" | "expired";
export type StudioJob = {
  id: number; status: StudioStatus; product: string; image: string | null; urgent: boolean;
  deadline: string; answer_due: string; fee: number | null;
};
export type StudioJobDetail = StudioJob & {
  model_id?: number;
  brief?: string | null;
  items?: { color: string | null; size: string | null; quantity: number }[];
  places?: Area[];
  references?: number[];
  versions?: { id: number; number: number; note: string | null; comment: string | null; created_at: string; places: number[] }[];
  questions?: { id: number; question: string; answer: string | null; at: string }[];
  limits?: { mb: number; minimum: number; warning: number };
};
export type StudioList = { accepts: boolean; data: StudioJob[]; current_page: number; last_page: number };

export const studioJobs = {
  list: (locale: string, page: number, signal?: AbortSignal) =>
    apiClient<StudioList>(`${studioPath(locale)}/jobs?page=${page}`, { requiresAuth: true, cache: "no-store", signal }),
  show: (locale: string, id: number, signal?: AbortSignal) =>
    apiClient<StudioJobDetail>(`${studioPath(locale)}/jobs/${id}`, { requiresAuth: true, cache: "no-store", signal }),
  send: (locale: string, path: string, body?: unknown, method = "POST") =>
    apiClient(`${studioPath(locale)}/${path}`, {
      method, requiresAuth: true, body: body instanceof FormData ? body : body === undefined ? undefined : JSON.stringify(body),
    }),
};

export const studioPath = (locale: string) => designerEndpoint.replace("/fa/", `/${locale}/`);
