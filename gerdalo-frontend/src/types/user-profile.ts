import type { Tombstone } from "@/types/tombstone";

/** Avatar shape from API (same as elsewhere). */
export interface PublicUserProfileAvatar {
  id: number;
  url: string | null;
  width: number | null;
  height: number | null;
  size_kb: number;
}

/** Public user profile from GET /api/{lang}/v1/users/profile/{user_id}. Fields omitted when not visible. */
export interface PublicUserProfile {
  id: number;
  full_name: string;
  email?: string;
  phone?: string | null;
  position?: string | null;
  about?: string | null;
  region?: { id: number; name: string; code?: string } | null;
  country?: { id: number; name: string } | null;
  counterparty?: { id: number; name: string } | null;
  avatar: PublicUserProfileAvatar | null;
  tombstones?: Tombstone[];
}
