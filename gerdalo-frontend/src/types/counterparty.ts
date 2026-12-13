import {
  LEGACY_GEO_SECOND_ID,
  LEGACY_GEO_SECOND_NAME,
} from "@/lib/legacy-geo-response-keys";

/** Logo shape from API */
export interface CounterpartyLogo {
  id: number;
  url: string | null;
  width: number | null;
  height: number | null;
  size_kb: number;
}

export interface CounterpartyLocation {
  id: number;
  region_id: number;
  region_name: string;
  country_id: number;
  country_name: string;
}

/**
 * Normalizes location rows from the API. Legacy payloads stored the geographic country
 * under the second-segment keys from {@link LEGACY_GEO_SECOND_ID} / {@link LEGACY_GEO_SECOND_NAME}.
 */
export function counterpartyLocationFromApi(raw: unknown): CounterpartyLocation {
  const r = raw as Record<string, unknown>;
  const id = Number(r.id ?? 0);
  const usesNewKeys = "region_id" in r || "region_name" in r;
  if (usesNewKeys) {
    return {
      id,
      region_id: Number(r.region_id ?? 0),
      region_name: String(r.region_name ?? ""),
      country_id: Number(r.country_id ?? 0),
      country_name: String(r.country_name ?? ""),
    };
  }
  return {
    id,
    region_id: Number(r.country_id ?? 0),
    region_name: String(r.country_name ?? ""),
    country_id: Number(r[LEGACY_GEO_SECOND_ID] ?? 0),
    country_name: String(r[LEGACY_GEO_SECOND_NAME] ?? ""),
  };
}

export function formatCounterpartyLocationLine(loc: CounterpartyLocation | Record<string, unknown>): string {
  const n = counterpartyLocationFromApi(loc);
  const parts = [n.region_name, n.country_name].filter((s) => s.length > 0);
  return parts.length ? parts.join(", ") : "";
}

/** Region label for list filters (legacy rows stored region name in `country_name`). */
export function counterpartyLocationRegionDisplay(loc: CounterpartyLocation | Record<string, unknown>): string {
  const n = counterpartyLocationFromApi(loc);
  return n.region_name || "";
}

export function normalizeCounterpartyLocations<T extends { locations?: unknown[] }>(data: T): T {
  if (!data?.locations?.length) return data;
  return {
    ...data,
    locations: data.locations.map((item) => counterpartyLocationFromApi(item)),
  };
}

export interface CounterpartyTeamMember {
  id: number;
  first_name: string;
  last_name: string;
  full_name?: string;
  email: string;
  user_type: string;
  position?: string | null;
  user_sectors?: { id: number; name: string }[];
  user_region?: { id: number; name: string } | null;
  user_country?: { id: number; name: string } | null;
  is_active: boolean;
  team_role?: string | null;
}

/** Assigned admin (Basic User) summary */
export interface AssignedAdminRef {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
}

export interface Counterparty {
  id: number;
  name: string;
  description?: string | null;
  sector_ids?: number[] | null;
  sub_sector_ids?: number[] | null;
  sectors?: { id: number; name: string }[];
  sub_sectors?: { id: number; name: string }[];
  institution_type_id?: number | null;
  institution_type?: { id: number; name: string } | null;
  facility_type_id?: number | null;
  facility_type?: { id: number; name: string } | null;
  deal_size_ids?: number[] | null;
  deal_sizes?: { id: number; name: string }[];
  facility_category_ids?: number[] | null;
  facility_categories?: { id: number; name: string }[];
  facility_type_ids?: number[] | null;
  facility_types?: { id: number; name: string }[];
  facility_ranking_ids?: number[] | null;
  facility_rankings?: { id: number; name: string }[];
  counterparty_level_id?: number | null;
  counterparty_level?: { id: number; name: string; level?: number } | null;
  /** Multiple assigned admins (webmaster sets; any of these can manage counterparty). */
  assigned_admin_ids?: number[] | null;
  admins?: AssignedAdminRef[];
  role_ids: number[];
  roles?: { id: number; name: string }[];
  locations: CounterpartyLocation[];
  logo?: CounterpartyLogo | null;
  team_members?: CounterpartyTeamMember[];
  /** Current user's role for this counterparty (e.g. "admin", "member"). When "member", UI is view-only. */
  my_role?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface CounterpartyListItem {
  id: number;
  name: string;
  description?: string | null;
  sectors?: { id: number; name: string }[];
  institution_type?: { id: number; name: string } | null;
  facility_type?: { id: number; name: string } | null;
  counterparty_level?: { id: number; name: string } | null;
  admins?: AssignedAdminRef[];
  role_ids?: number[];
  deal_size_ids?: number[];
  deal_sizes?: { id: number; name: string }[];
  locations?: CounterpartyLocation[];
  logo?: CounterpartyLogo | null;
}

export interface CounterpartiesListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: CounterpartyListItem[];
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface CounterpartyResponse {
  success: boolean;
  code: string;
  message: string;
  data: Counterparty;
}

export interface CreateCounterpartyRequest {
  name: string;
  /** Optional list of assigned admin user IDs. */
  assigned_admin_ids?: number[];
}

export interface UpdateCounterpartyRequest {
  name?: string;
  description?: string | null;
  sector_ids?: number[] | null;
  sub_sector_ids?: number[] | null;
  institution_type_id?: number | null;
  facility_type_id?: number | null;
  deal_size_ids?: number[] | null;
  facility_category_ids?: number[] | null;
  facility_type_ids?: number[] | null;
  facility_ranking_ids?: number[] | null;
  counterparty_level_id?: number | null;
  /** Set/replace list of assigned admin user IDs. Pass null to clear all. */
  assigned_admin_ids?: number[] | null;
  role_ids?: number[];
  locations?: { region_id: number; country_id: number }[];
}

export interface AddTeamMemberRequest {
  user_id: number;
  team_role?: string;
}

export interface SortTeamRequest {
  user_ids: number[];
}

export interface CreateInfoUserRequest {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  position?: string;
  team_role?: string;
}

export interface CounterpartyOption {
  id: number;
  name: string;
}

export interface CounterpartiesForSignupResponse {
  success: boolean;
  code: string;
  message: string;
  data: CounterpartyOption[];
}

export interface UserSearchResult {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  user_type: string;
  position?: string;
}

export interface CounterpartyUsersSearchResponse {
  success: boolean;
  code: string;
  message: string;
  data: UserSearchResult[];
}
