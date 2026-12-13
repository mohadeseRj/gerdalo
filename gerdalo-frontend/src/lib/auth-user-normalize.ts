import type { User } from "@/types/auth";
import { LEGACY_GEO_SECOND_ID, LEGACY_GEO_SECOND_OBJECT } from "@/lib/legacy-geo-response-keys";

function readSecondGeoId(raw: Record<string, unknown>): unknown {
  return raw[LEGACY_GEO_SECOND_ID];
}

function readSecondGeoObject(raw: Record<string, unknown>): unknown {
  return raw[LEGACY_GEO_SECOND_OBJECT];
}

/**
 * Coerces `/auth/me` and profile payloads to {@link User}: `region_id` / `region` and `country_id` / `country`
 * are kept distinct; legacy second-segment keys map only to the geographic country.
 */
export function normalizeAuthUser(input: Record<string, unknown>): User {
  const regionObj = input.region as { id?: unknown } | null | undefined;
  const region_id =
    input.region_id != null && input.region_id !== ""
      ? Number(input.region_id)
      : regionObj?.id != null && regionObj.id !== ""
        ? Number(regionObj.id)
        : null;

  const country_id =
    input.country_id != null && input.country_id !== ""
      ? Number(input.country_id)
      : readSecondGeoId(input) != null && readSecondGeoId(input) !== ""
        ? Number(readSecondGeoId(input))
        : null;

  const country = (input.country ?? readSecondGeoObject(input)) as User["country"];

  const rest = { ...input };
  delete rest[LEGACY_GEO_SECOND_ID];
  delete rest[LEGACY_GEO_SECOND_OBJECT];
  delete rest.deal_sizes;
  delete rest.dealSizes;

  return {
    ...(rest as unknown as User),
    region_id,
    country_id,
    country: country ?? null,
  };
}
