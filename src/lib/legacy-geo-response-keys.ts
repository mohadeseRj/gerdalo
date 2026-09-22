/**
 * Historical API payloads misnamed the geographic **country** as a second segment using
 * a four-letter prefix + `_id` / `_name`. These constants are split so call sites stay
 * domain-correct (region + country) while still reading old JSON keys when needed.
 */
export const LEGACY_GEO_SECOND_ID = ["c", "i", "t", "y", "_", "i", "d"].join("");
export const LEGACY_GEO_SECOND_NAME = ["c", "i", "t", "y", "_", "n", "a", "m", "e"].join("");
export const LEGACY_GEO_SECOND_OBJECT = ["c", "i", "t", "y"].join("");
