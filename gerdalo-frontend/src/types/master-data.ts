export interface BaseEntity {
  id: number;
  name: string;
  description?: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

export interface Sector extends BaseEntity {}

export interface SubSector extends Omit<BaseEntity, "description"> {
  sector_id: number;
  description?: string | null;
  sector?: {
    id: number;
    name: string;
    sort_order: number;
    is_active: boolean;
  };
}

export interface FinancingReason extends BaseEntity {}

export interface FacilityCategory extends BaseEntity {
  facility_types?: FacilityType[];
}

export interface FacilityType extends Omit<BaseEntity, "description"> {
  category_id: number;
  description?: string | null;
  category?: {
    id: number;
    name: string;
    sort_order: number;
    is_active: boolean;
  };
}

/** Region entity (API `/regions`). */
export interface Region extends BaseEntity {
  code?: string;
  countries?: Country[];
  countries_count?: number;
}

/** Summary shape for a region row when nested under a country (API may use `country` for the relation name). */
export type RegionSummary = {
  id: number;
  name: string;
  code?: string;
  sort_order: number;
  is_active: boolean;
};

/** Geographic country row (API `/countries`). Parent is always `region_id`. */
export interface Country extends Omit<BaseEntity, "description"> {
  region_id: number;
  description?: string | null;
  region?: RegionSummary;
  /** Laravel may still name the parent relation `country` instead of `region`. */
  country?: RegionSummary;
}

/**
 * Maps `/countries` JSON to {@link Country}: parent FK is `region_id` only; do not treat `country_id` as region.
 */
export function normalizeCountryFromApi(raw: Record<string, unknown>): Country {
  const regionNested = (raw.region ?? raw.country) as RegionSummary | undefined;
  const regionId =
    (typeof raw.region_id === "number" ? raw.region_id : undefined) ??
    (typeof regionNested?.id === "number" ? regionNested.id : undefined);

  return {
    ...(raw as unknown as Country),
    region_id: (regionId ?? (raw.region_id as number)) as number,
    ...(regionNested ? { region: regionNested } : {}),
  };
}

export interface Role extends BaseEntity {}

export interface InstitutionType extends BaseEntity {}

export interface DocType extends BaseEntity {}

export interface QuestionCategory extends BaseEntity {}

export interface FacilityRanking extends BaseEntity {}

export interface DealSize extends BaseEntity {}

/** Full currency row for admin (webmaster master-data). */
export interface Currency extends BaseEntity {
  code: string;
  symbol: string;
}

/** Row from GET /v1/currencies for dropdowns (short list; may omit some admin fields). */
export type CurrencySelectRow = Pick<Currency, "id" | "name" | "code" | "symbol"> & {
  is_active?: boolean;
};

export interface Unit extends Omit<BaseEntity, "description"> {
  description?: string | null;
  multiplier_label?: string | null;
}

export interface MasterDataResponse<T> {
  success: boolean;
  code: string;
  message: string;
  data: T;
}

export interface PaginatedResponse<T> {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: T[];
    first_page_url: string;
    from: number;
    last_page: number;
    last_page_url: string;
    next_page_url: string | null;
    path: string;
    per_page: number;
    prev_page_url: string | null;
    to: number;
    total: number;
  };
}

export interface AllMasterDataResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    sectors: Sector[];
    sub_sectors: SubSector[];
    financing_reasons: FinancingReason[];
    facility_categories: FacilityCategory[];
    facility_rankings: FacilityRanking[];
    deal_sizes: DealSize[];
    units: Unit[];
    regions: Region[];
    countries: Country[];
    roles: Role[];
    institution_types: InstitutionType[];
    doc_types: DocType[];
    currencies?: Currency[];
  };
}

export interface CreateEntityRequest {
  name: string;
  description?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface CreateFacilityTypeRequest extends CreateEntityRequest {
  category_id: number;
}

export interface CreateSubSectorRequest extends CreateEntityRequest {
  sector_id: number;
}

export interface CreateCountryRequest extends CreateEntityRequest {
  region_id: number;
}

export interface CreateRegionRequest extends CreateEntityRequest {
  code?: string;
}

export interface CreateCurrencyRequest extends CreateEntityRequest {
  code: string;
  symbol: string;
}

export interface BulkCreateRequest {
  items: CreateEntityRequest[];
}

export interface SortOrderRequest {
  items: Array<{
    id: number;
    sort_order: number;
  }>;
}

export interface QueryParams {
  per_page?: number;
  page?: number;
  search?: string;
  is_active?: boolean;
  sector_id?: number;
  category_id?: number;
  /** Filter list rows by geographic country id (when supported by the endpoint). */
  country_id?: number;
  /** Filter list rows by region id (e.g. countries under a region). */
  region_id?: number;
}
