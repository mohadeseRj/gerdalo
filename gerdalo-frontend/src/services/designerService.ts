import apiClient from "@/lib/api-client";
import type { Translations } from "@/lib/catalog-publication-form";
import type { ProductPage } from "@/services/productService";

export const designerEndpoint = "/fa/v1/designer";
export const designerStatuses = ["pending_review", "approved", "rejected", "disabled", "needs_correction", "blocked"] as const;
export type DesignerStatus = typeof designerStatuses[number];

export type DesignerApplication = {
  id: string;
  submitted_at: string;
  experience: string;
  plans: string;
  portfolio?: string | null;
};

export type Acceptance = { version: number; accepted_at: string };
export type DesignerTerms = {
  current: { version: number; body: string; effective_at: string } | null;
  accepted: boolean;
  latest_acceptance: Acceptance | null;
};

export type DesignerSummary = {
  reviewer?: string | null;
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
  has_form?: boolean;
  application: DesignerApplication | null;
  profile: DesignerProfile;
  languages: DesignerLanguage[];
  reason: string | null;
  current_terms_version: number | null;
  accepted_current_terms: boolean;
  latest_acceptance: Acceptance | null;
  last_login_at: string | null;
};

export type DesignerLanguage = { code: string; name: string; direction: "rtl" | "ltr" };
export type DesignerAvatar = { url: string | null };
export type DesignerProfile = {
  version: number;
  phone: string | null;
  avatar: DesignerAvatar | null;
  translations: Translations;
};

export const dashboardCounts = ["total", "published", "draft", "pending_review", "approved", "rejected"] as const;
export type DesignerDashboard = Record<typeof dashboardCounts[number], number>;

export async function getDesignerDashboard() {
  const { data } = await apiClient<{ data: DesignerDashboard }>(designerEndpoint + "/dashboard", {
    requiresAuth: true, cache: "no-store",
  });
  return data;
}

export async function getDesignerProfile() {
  const { data } = await apiClient<{ data: DesignerProfile }>(designerEndpoint + "/profile", {
    requiresAuth: true, cache: "no-store",
  });
  return data;
}

export type PublishedDesigner = {
  profile: { id: number; slug: string; name: string; description: string | null; avatar: DesignerAvatar | null; links?: string[] };
  locales: Record<string, string>;
  products: ProductPage;
  collections?: import('@/types/taxonomy').TaxonomyLink[];
};

export async function getDesignerTerms(): Promise<DesignerTerms> {
  const { data } = await apiClient<{ data: DesignerTerms }>(designerEndpoint + "/terms", {
    requiresAuth: true, disable401Redirect: true, cache: "no-store",
  });
  return data;
}
