export interface ProjectUser {
  id: number;
  identifier: string;
  first_name: string;
  last_name: string;
  full_name?: string;
  email: string;
  role_id?: number;
  user_type?: string;
  position?: string;
}

export interface ProjectAdmin extends ProjectUser {
  role_id: number;
}

export interface ProjectCounterparty {
  id: number;
  name: string;
}

export interface ProjectCurrency {
  id: number;
  name: string;
  code: string;
  symbol: string;
}

export interface ProjectSimpleEntity {
  id: number;
  name: string;
}

export interface ProjectUnit extends ProjectSimpleEntity {
  multiplier_label?: string | null;
}

/** Linked borrower organisation (GET project); prefer over plain `borrower` when present. */
export interface ProjectBorrowerCounterpartyRef {
  id: number;
  name: string;
}

export function getProjectBorrowerCounterpartyId(project: {
  borrower_counterparty?: ProjectBorrowerCounterpartyRef | null;
  borrower_counterparty_id?: number | null;
}): number | null {
  const raw = project.borrower_counterparty?.id ?? project.borrower_counterparty_id;
  if (raw == null) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

export function getProjectBorrowerDisplay(project: {
  borrower_counterparty?: ProjectBorrowerCounterpartyRef | null;
  borrower?: string | null;
}): string {
  const fromRef = project.borrower_counterparty?.name?.trim();
  if (fromRef) return fromRef;
  return project.borrower?.trim() ?? "";
}

/**
 * Facility-related API fields use legacy names: `facility_category` is shown in the UI as
 * "Facility type"; `facility_type` is shown as "Financing instrument". Keep property names
 * aligned with the backend unless both are migrated together.
 */
export interface Project {
  id: number;
  identifier: string;
  name: string;
  description?: string | null;
  borrowing_entities?: string | null;
  project_status: "Ongoing" | "Completed" | "Paused" | "Abandoned";
  initial_financing_amount?: number | null;
  financing_unit?: string | null;
  borrower_counterparty?: ProjectBorrowerCounterpartyRef | null;
  borrower_counterparty_id?: number | null;
  borrower?: string | null;
  region?: ProjectSimpleEntity | null;
  country?: ProjectSimpleEntity | null;
  sectors?: ProjectSimpleEntity[];
  sub_sectors?: ProjectSimpleEntity[];
  sub_sector_ids?: number[];
  financing_reason?: ProjectSimpleEntity | null;
  facility_category?: ProjectSimpleEntity | null;
  facility_ranking?: ProjectSimpleEntity | null;
  facility_type?: ProjectSimpleEntity | null;
  deal_size?: ProjectSimpleEntity | null;
  currency?: ProjectCurrency | null;
  unit?: ProjectUnit | null;
  admins?: ProjectAdmin[];
  creator?: ProjectUser;
  /** Calendar start for timeline; when null, UI uses `created_at` date. */
  project_start_date?: string | null;
  created_at: string;
  updated_at: string;
}

export function borrowerCounterpartyRefFromProject(project: Project): ProjectBorrowerCounterpartyRef | null {
  const id = getProjectBorrowerCounterpartyId(project);
  if (id == null) return null;
  const name =
    project.borrower_counterparty?.name?.trim() ||
    project.borrower?.trim() ||
    `Counterparty #${id}`;
  return { id, name };
}

export interface ProjectListItem {
  id: number;
  identifier: string;
  name: string;
  description?: string | null;
  borrower_counterparty?: ProjectBorrowerCounterpartyRef | null;
  borrower_counterparty_id?: number | null;
  borrower?: string | null;
  borrowing_entities?: string | null;
  project_status: "Ongoing" | "Completed" | "Paused" | "Abandoned";
  sectors?: ProjectSimpleEntity[];
  /** Projects table "Facility type" column reads this field, not `facility_type`. */
  facility_category?: ProjectSimpleEntity | null;
  /** Same entity as full `Project.facility_type`; omitted from list column by design. */
  facility_type?: ProjectSimpleEntity | null;
  created_at: string;
  updated_at: string;
}

export interface CreateProjectRequest {
  name: string;
  borrower_counterparty_id?: number | null;
  borrowing_entities?: string | null;
}

export interface UpdateProjectRequest {
  name?: string;
  region_id?: number | null;
  country_id?: number | null;
  sector_ids?: number[] | null;
  sub_sector_ids?: number[] | null;
  financing_reason_id?: number | null;
  /** FK to facility_types record (UI: financing instrument). */
  facility_type_id?: number | null;
  facility_ranking_id?: number | null;
  initial_financing_amount?: number | null;
  financing_unit?: string | null;
  currency_id?: number | null;
  deal_size_id?: number | null;
  unit_id?: number | null;
  borrower_counterparty_id?: number | null;
  description?: string | null;
  borrowing_entities?: string | null;
  project_status?: "Ongoing" | "Completed" | "Paused" | "Abandoned";
  /** ISO date `YYYY-MM-DD` for project timeline anchor. */
  project_start_date?: string | null;
}

export interface UpdateProjectAdminRoleRequest {
  role_id: number;
}

export interface ProjectMemberCounterparty {
  id: number;
  name: string;
  members: ProjectMemberDetail[];
}

export interface ProjectRole {
  project_role: { id: number; name: string } | null;
  counterparties?: ProjectMemberCounterparty[];
}

export interface ProjectMemberDetail {
  id: number;
  identifier: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  user_type: string;
  position?: string | null;
  member_types: string[];
  user_country?: ProjectSimpleEntity | null;
  user_sectors?: ProjectSimpleEntity[];
  is_active: boolean;
}

export interface SearchUserRequest {
  email: string;
}

export interface SearchUserResponse {
  id: number;
  identifier: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  user_type: string;
  position?: string | null;
  counterparties: ProjectCounterparty[];
}

export interface AddMemberRequest {
  user_id: number;
  project_role_id: number;
  member_types: string[];
}

export interface UpdateMemberRequest {
  project_role_id?: number;
  member_types?: string[];
}

export interface ProjectDocument {
  id: number;
  document_name: string;
  folder_path: string;
  uploaded_at: string;
  created_at: string;
  doc_type?: ProjectSimpleEntity | null;
  file: {
    id: number;
    url: string;
    original_filename: string;
    mime_type: string;
    size: number;
    size_kb: number;
    size_mb: number;
    type: string;
  };
  uploaded_by: ProjectUser;
}

export interface UploadDocumentRequest {
  document: File;
  doc_type_id: number;
  document_name?: string;
  folder_path?: string;
}

export interface UpdateDocumentRequest {
  document_name: string;
  folder_path?: string;
}

export interface MoveDocumentRequest {
  folder_path: string;
  action: "move" | "copy";
}

export interface ProjectTask {
  id: number;
  task_code: string;
  workstream: string;
  task_name: string;
  duration_weeks: number | null;
  sort_order: number;
  /** When present, drives timeline bar color (Not Started / In Progress / Completed). */
  status?: string | null;
  assigned_role?: ProjectSimpleEntity | null;
  assigned_counterparty?: ProjectCounterparty | null;
  depends_on?: string[];
}

export interface UpdateTaskRequest {
  assigned_role_id?: number | null;
  assigned_counterparty_id?: number | null;
  duration_weeks?: number | null;
}

export interface DocumentRequirement {
  id: number;
  document_name: string;
  status: "Excluded" | "To be prepared" | "Drafting Started" | "Ready";
  sort_order: number;
  assigned_role?: ProjectSimpleEntity | null;
  assigned_counterparty?: ProjectCounterparty | null;
}

export interface UpdateDocumentRequirementRequest {
  assigned_role_id?: number | null;
  assigned_counterparty_id?: number | null;
  status?: "Excluded" | "To be prepared" | "Drafting Started" | "Ready";
}

/** Question category from API (relation key: question_category_id). */
export interface QuestionCategoryRef {
  id: number;
  name: string;
  description?: string | null;
}

export interface QuestionUser {
  id: number;
  identifier: string;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
  counterparties: ProjectCounterparty[];
}

export interface Answer {
  id: number;
  answer: string;
  answer_type: "Draft" | "Final";
  created_at: string;
  updated_at: string;
  answered_by: QuestionUser;
}

export interface Question {
  id: number;
  parent_question_id?: number | null;
  title: string;
  question: string;
  question_preview?: string;
  status: "Open" | "Pending" | "Answered" | "Closed";
  created_at: string;
  updated_at: string;
  /** API may return as category, question_category, or topic */
  category?: QuestionCategoryRef | null;
  question_category?: QuestionCategoryRef | null;
  topic?: QuestionCategoryRef | null;
  /** Counterparty that asked the question */
  from?: ProjectCounterparty | null;
  /** Counterparties expected to answer */
  to?: ProjectCounterparty[];
  submitted_by: QuestionUser;
  answers?: Answer[];
  answers_count?: number;
}

export interface CreateQuestionRequest {
  title: string;
  question: string;
  topic_id?: number | null;
  question_category_id?: number | null;
  parent_question_id?: number | null;
  assigned_counterparty_ids?: number[];
}

export interface UpdateQuestionRequest {
  question_category_id?: number | null;
  title?: string;
  question?: string;
  status?: "Open" | "Pending" | "Answered" | "Closed";
  assigned_counterparty_ids?: number[];
}

export interface CreateAnswerRequest {
  answer: string;
  answer_type: "Draft" | "Final";
}

export interface UpdateAnswerRequest {
  answer?: string;
  answer_type?: "Draft" | "Final";
}

export interface ProjectResponse {
  success: boolean;
  code: string;
  message: string;
  data: Project;
}

export interface ProjectsListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: ProjectListItem[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

export interface ProjectMembersResponse {
  success: boolean;
  code: string;
  message: string;
  data: ProjectRole[];
}

export interface SearchUserResultResponse {
  success: boolean;
  code: string;
  message: string;
  data: SearchUserResponse;
}

export interface ProjectDocumentsResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: ProjectDocument[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

export interface ProjectTasksResponse {
  success: boolean;
  code: string;
  message: string;
  data: ProjectTask[];
}

/** GET /projects/{projectId}/counterparties – list counterparties linked to the project (for task/requirement assignment). */
export interface ProjectCounterpartiesResponse {
  success?: boolean;
  code?: string;
  message?: string;
  data: ProjectCounterparty[];
}

export interface DocumentRequirementsResponse {
  success: boolean;
  code: string;
  message: string;
  data: DocumentRequirement[];
}

export interface QuestionsResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: Question[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

export interface QuestionResponse {
  success: boolean;
  code: string;
  message: string;
  data: Question;
}

/** Cross-project question item returned by GET /v1/my-questions */
export interface MyQuestion {
  id: number;
  title: string;
  question: string;
  question_preview?: string;
  status: "Open" | "Pending" | "Answered" | "Closed";
  created_at: string;
  updated_at: string;
  category?: QuestionCategoryRef | null;
  question_category?: QuestionCategoryRef | null;
  from?: ProjectCounterparty | null;
  to?: ProjectCounterparty[];
  answers_count?: number;
  project?: {
    id: number;
    name: string;
    identifier: string;
  } | null;
}

/** Assigned question returned by GET /v1/projects/{projectId}/assigned-questions */
export type AssignedQuestion = Question & {
  project?: { id: number; name: string; identifier: string } | null;
};

export interface AssignedQuestionsResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: AssignedQuestion[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

export interface MyQuestionsResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: MyQuestion[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

/** Recommended counterparties – credential from tombstone. */
export interface RecommendedCredential {
  id: number;
  title: string;
  year: number | null;
}

/** Logo for counterparty. */
export interface RecommendedCounterpartyLogo {
  id: number;
  url: string;
  width: number;
  height: number;
  size_kb: number;
}

/** Counterparty in recommended list. */
export interface RecommendedCounterparty {
  id: number;
  name: string;
  logo: RecommendedCounterpartyLogo | null;
  credentials: RecommendedCredential[];
  /** True if this counterparty is in outreach for any role (aggregate; prefer in_outreach_role_ids when present). */
  is_in_outreach?: boolean;
  /** Role IDs this counterparty is in outreach for on this project (per-role outreach). */
  in_outreach_role_ids?: number[];
}

/** Role row in a category. */
export interface RecommendedRoleRow {
  role_key: string;
  role_label: string;
  role_id?: number | null;
  /** When several roles apply to this row, list them; otherwise use role_id. */
  role_ids?: number[] | null;
  counterparties: RecommendedCounterparty[];
}

/** Category in recommended counterparties. */
export interface RecommendedCategory {
  key: string;
  label: string;
  rows: RecommendedRoleRow[];
}

/** GET /projects/{projectId}/recommended-counterparties */
export interface RecommendedCounterpartiesResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    categories: RecommendedCategory[];
  };
}

/** Outreach list item (legacy flat format). */
export interface OutreachCounterparty {
  id: number;
  name: string;
  logo: RecommendedCounterpartyLogo | null;
}

/** Key contact in outreach entry. */
export interface OutreachKeyContact {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
}

/** Proposal file in outreach entry. */
export interface OutreachProposalFile {
  id: number;
  document_name: string;
  download_url: string | null;
}

/** Single outreach entry (full structure from backend). */
export interface OutreachEntry {
  id: number;
  role: { id: number; name: string } | null;
  counterparty: {
    id: number;
    name: string;
    logo: RecommendedCounterpartyLogo | null;
  };
  key_contacts: OutreachKeyContact[];
  nda_sent: boolean;
  rfp_sent: boolean;
  proposal_received: boolean;
  proposal_file: OutreachProposalFile | null;
  is_selected: boolean;
  comment?: string | null;
}

/** GET /projects/{projectId}/outreach – returns entries array. */
export interface OutreachListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    entries: OutreachEntry[];
  };
}

/** Row from GET .../outreach/counterparties-search (paginated `data.data[]`). */
export interface OutreachCounterpartySearchRow {
  id: number;
  name: string;
  logo: RecommendedCounterpartyLogo | null;
}

/** POST .../outreach — 201 returns new entry; 200 with ALREADY_IN_OUTREACH when duplicate. */
export interface AddToOutreachApiResponse {
  success: boolean;
  code: string;
  message: string;
  data: OutreachEntry;
}

// --- Final Terms (project-level) ---

export interface FinalTermsOverviewRow {
  id: number;
  column_1: string;
  column_2: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface FinalTermsOverviewResponse {
  success: boolean;
  code: string;
  message: string;
  data: FinalTermsOverviewRow[];
}

export interface FinalTermsOverviewReplaceRequest {
  rows: Array<{ column_1: string; column_2: string }>;
}

export interface FinalTermsOverviewRowResponse {
  success: boolean;
  code: string;
  message: string;
  data: FinalTermsOverviewRow;
}

export interface FinalTermsLendersColumn {
  id: number;
  title: string;
  position: number;
}

export interface FinalTermsLendersRow {
  id: number;
  position: number;
  cells: Record<string, string>;
  cell_ids?: Record<string, number>;
}

export interface FinalTermsLendersGrid {
  columns: FinalTermsLendersColumn[];
  rows: FinalTermsLendersRow[];
}

export interface FinalTermsLendersResponse {
  success: boolean;
  code: string;
  message: string;
  data: FinalTermsLendersGrid;
}

export interface FinalTermsLendersColumnResponse {
  success: boolean;
  code: string;
  message: string;
  data: FinalTermsLendersColumn;
}

export interface FinalTermsDocumentFile {
  file_name: string;
  mime_type: string;
  url: string;
  size: number;
}

export interface FinalTermsDocumentUploadedBy {
  id: number;
  identifier: string;
  first_name: string;
  last_name: string;
  full_name: string;
}

export interface FinalTermsDocument {
  id: number;
  document: FinalTermsDocumentFile;
  uploaded_at: string;
  uploaded_by: FinalTermsDocumentUploadedBy;
}

export interface FinalTermsDocumentsListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: FinalTermsDocument[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

export interface FinalTermsDocumentResponse {
  success: boolean;
  code: string;
  message: string;
  data: FinalTermsDocument;
}

// --- Waivers and Amendment (Tab 9) ---

export type WaiverAmendmentStatus = "Pending" | "Approved" | "Rejected";

export interface WaiverAmendmentListItem {
  id: number;
  request_date: string;
  historical_request: string;
  status: WaiverAmendmentStatus;
  status_display: string;
  voting_approved_count: number | null;
  voting_total_count: number | null;
}

export interface WaiverAmendmentSubmittedBy {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
}

/** Voter in the votes array (same shape as submitted_by). */
export interface WaiverAmendmentVoter {
  id: number;
  first_name: string;
  last_name: string;
  full_name: string;
  email: string;
}

export interface WaiverAmendmentVote {
  user_id: number;
  approved: boolean;
  voter: WaiverAmendmentVoter;
  voted_at: string;
}

export interface WaiverAmendmentCurrentUserVote {
  approved: boolean;
  voted_at: string;
}

export interface WaiverAmendmentDetail extends WaiverAmendmentListItem {
  title: string;
  description: string | null;
  created_at: string;
  updated_at: string;
  submitted_by: WaiverAmendmentSubmittedBy;
  votes?: WaiverAmendmentVote[];
  current_user_vote?: WaiverAmendmentCurrentUserVote | null;
}

export interface WaiverAmendmentListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: WaiverAmendmentListItem[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

export interface WaiverAmendmentDetailResponse {
  success: boolean;
  code: string;
  message: string;
  data: WaiverAmendmentDetail;
}

export interface CreateWaiverAmendmentRequest {
  title: string;
  description?: string;
}
