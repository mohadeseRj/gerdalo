/** GET api/{lang}/v1/webmaster/statistics/overview */
export interface WebmasterStatisticsOverview {
  users: {
    total: number;
    active: number;
    inactive: number;
    email_verified: number;
    email_unverified: number;
  };
  signups: {
    today: number;
    last_7_days: number;
    last_30_days: number;
  };
  pending_counterparty_assignments: number;
}

/** GET api/{lang}/v1/webmaster/statistics/signups */
export type SignupsPeriod = "today" | "7d" | "30d" | "90d" | "custom";
export type SignupsGroupBy = "day" | "week" | "month";

export interface SignupsResponse {
  total_signups: number;
  by_interval: Array<{ interval: string; count: number }>;
  users?: {
    data: Array<{
      id: number;
      identifier?: string;
      full_name?: string;
      email?: string;
      created_at?: string;
    }>;
    total: number;
    per_page: number;
    current_page: number;
  };
}

/** GET api/{lang}/v1/webmaster/statistics/pending-counterparty-assignments */
export interface PendingCounterpartyAssignmentUser {
  id: number;
  identifier?: string;
  full_name?: string;
  email?: string;
  created_at?: string;
  requested_counterparty_id?: number | null;
  requested_counterparty_name?: string | null;
  requested_counterparty?: { id: number; name: string } | null;
  status: "pending_activation" | "not_in_list";
}

export interface PendingCounterpartyAssignmentsResponse {
  data: PendingCounterpartyAssignmentUser[];
  total: number;
  per_page: number;
  current_page: number;
}

/** GET api/{lang}/v1/webmaster/statistics/users-by-type */
export interface UsersByTypeItem {
  user_type: string;
  count: number;
}

export type UsersByTypeResponse = UsersByTypeItem[];

/** GET api/{lang}/v1/webmaster/statistics/users-by-region */
export interface UsersByRegionItem {
  id: number;
  name: string;
  count: number;
}

/** Response body `data` for users-by-region (counts grouped by region). */
export interface UsersByRegionResponse {
  by_region: UsersByRegionItem[];
}
