/** Actor (user who performed the action) from logs API. */
export interface LogActor {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
}

/** Single change entry in meta.changes (X changed to Y). */
export interface LogMetaChange {
  field: string;
  field_label?: string;
  from: unknown;
  to: unknown;
  /** Human-readable summary, e.g. "Roles: — → Debt Advisor, Lender, Coordinator" */
  summary?: string;
}

/** Meta object on a log entry (e.g. changes array for updates). */
export interface LogMeta {
  changes?: LogMetaChange[];
  [key: string]: unknown;
}

/** Subject display from logs API (entity the log is about). */
export interface LogSubjectDisplay {
  id: number;
  display_name: string;
}

/** Single log entry from GET /api/{lang}/v1/webmaster/logs. */
export interface LogEntry {
  id: number;
  type: string;
  category: string;
  action: string;
  description: string;
  actor_id: number;
  actor_type: string;
  user_type: string;
  subject_type: string | null;
  subject_id: number | null;
  /** Display for the entity this log is about (e.g. "Giulia Benedet"). Use for label; use id with subject_type for links. */
  subject_display: LogSubjectDisplay | null;
  request_method: string;
  request_path: string;
  request_route_name: string | null;
  ip: string | null;
  user_agent: string | null;
  status: "success" | "failure";
  http_status: number | null;
  meta: LogMeta | null;
  created_at: string;
  actor: LogActor | null;
}

export interface LogsListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: LogEntry[];
    per_page: number;
    total: number;
    last_page: number;
    from: number | null;
    to: number | null;
  };
}

/** Filter option item from GET /api/{lang}/v1/webmaster/logs/actions. */
export interface LogFilterOption {
  value: string;
  label: string;
}

/** Action filter option (may include category for grouping). */
export interface LogActionOption extends LogFilterOption {
  category?: string;
}

/** Response from GET /api/{lang}/v1/webmaster/logs/actions. */
export interface LogsActionsResponse {
  categories: LogFilterOption[];
  actions: LogActionOption[];
  statuses: LogFilterOption[];
  user_types: LogFilterOption[];
  subject_types: LogFilterOption[];
}
