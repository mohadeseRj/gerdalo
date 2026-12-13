export interface TombstoneLogo {
  id: number;
  url: string;
  width: number;
  height: number;
  size_kb: number;
}

export interface Tombstone {
  id: number;
  borrower_name: string | null;
  sector: string | null;
  counterparty_roles: string | null;
  facility_type: string | null;
  amount: string | null;
  year?: string | null;
  logo: TombstoneLogo | null;
}

export interface TombstoneListResponse {
  success: boolean;
  message?: string;
  data: {
    data: Tombstone[];
    total?: number;
    per_page?: number;
    current_page?: number;
    last_page?: number;
  };
}

export interface TombstoneResponse {
  success: boolean;
  message?: string;
  data: Tombstone;
}

export interface TombstoneCreateRequest {
  borrower_name?: string | null;
  sector?: string | null;
  counterparty_roles?: string | null;
  facility_type?: string | null;
  amount?: string | null;
  year?: string | null;
}

export interface TombstoneUpdateRequest extends TombstoneCreateRequest {}
