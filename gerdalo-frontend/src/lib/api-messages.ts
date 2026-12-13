/**
 * English API user-facing message fallbacks.
 * Canonical copy lives in `common.api.errors` (en/fa dictionaries).
 * Used by the non-React API client when a locale-aware translator is unavailable.
 */
export const API_ERROR_MESSAGES = {
  sessionExpired: "Session expired. Please sign in again.",
  network: "Network error. Please check your connection.",
  generic: "An error occurred",
} as const;

export type ApiErrorMessageKey = keyof typeof API_ERROR_MESSAGES;
