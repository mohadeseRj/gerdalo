import apiClient from "@/lib/api-client";
import type { LoginResponse } from "@/types/auth";

export const designerEndpoint = "/fa/v1/designer";
export const adminDesignersEndpoint = "/v1/admin/designers";
export const designerStatuses = ["pending_review", "approved", "rejected", "disabled"] as const;
export type DesignerStatus = typeof designerStatuses[number];

export type DesignerLogin = LoginResponse | {
  code: "DESIGNER_ACCOUNT_STATUS";
  data: { status: DesignerStatus; email_verified: boolean; reason: string | null };
};

export type Acceptance = { version: number; accepted_at: string };
export type DesignerTerms = {
  current: { version: number; body: string; effective_at: string } | null;
  accepted: boolean;
  latest_acceptance: Acceptance | null;
};

export type DesignerSummary = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  status: DesignerStatus;
  email_verified: boolean;
  created_at: string | null;
  updated_at: string | null;
};

export type DesignerDetail = DesignerSummary & {
  avatar: { url: string | null } | null;
  about: string | null;
  reason: string | null;
  current_terms_version: number | null;
  accepted_current_terms: boolean;
  latest_acceptance: Acceptance | null;
  last_login_at: string | null;
};

export async function getDesignerTerms(): Promise<DesignerTerms> {
  const { data } = await apiClient<{ data: DesignerTerms }>(designerEndpoint + "/terms", {
    requiresAuth: true, disable401Redirect: true, cache: "no-store",
  });
  return data;
}

export const designerTransitions = {
  pending_review: ["approve", "reject"],
  approved: ["disable"],
  rejected: ["approve"],
  disabled: ["enable"],
} as const;
