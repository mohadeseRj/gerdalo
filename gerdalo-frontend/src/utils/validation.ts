/** Placeholder/example for phone inputs. Use across all phone fields for consistency. */
export const PHONE_PLACEHOLDER = "+1 234 567 8900";

/** Max length for user profile / directory “About” (aligned with API). */
export const USER_PROFILE_ABOUT_MAX_LENGTH = 500;

/** Max length for master-data description textareas. */
export const MASTER_DATA_DESCRIPTION_MAX_LENGTH = 500;

type TranslateFn = (key: string, values?: Record<string, string | number | Date>) => string;

// Normalize field error for display: API often returns { field: ["message"] }, we set { field: "message" }
export function getFieldError(errors: Record<string, unknown> | undefined, field: string): string | undefined {
  const value = errors?.[field];
  if (value == null) return undefined;
  return Array.isArray(value) ? (value[0] as string) : (value as string);
}

export function normalizeDigits(value: string): string {
  return value.replace(/[۰-۹٠-٩]/g, (digit) => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(digit) % 10));
}

// Validation functions for form fields
export const emailValidation = (value: string, t?: TranslateFn): string | null => {
  if (value && !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(value)) {
    return t?.("invalidEmail") ?? "Invalid email address";
  }
  return null;
};

export const urlValidation = (value: string, t?: TranslateFn): string | null => {
  if (value && !/^https?:\/\/.+/i.test(value)) {
    return t?.("invalidUrl") ?? "Invalid URL format (must start with http:// or https://)";
  }
  return null;
};

export const phoneValidation = (value: string, t?: TranslateFn): string | null => {
  const digits = value.replace(/[\s\-\(\)]/g, "");
  // Allow IR locals (09…) and E.164 (+98… / 98…)
  if (digits && !/^(\+?\d{8,15}|0\d{9,14})$/.test(digits)) {
    return t?.("invalidPhone") ?? "Invalid phone number format";
  }
  return null;
};

export const requiredValidation = (value: any, t?: TranslateFn): string | null => {
  if (!value || (typeof value === "string" && value.trim() === "")) {
    return t?.("required") ?? "This field is required";
  }
  return null;
};

export const minLengthValidation =
  (minLength: number, t?: TranslateFn) =>
  (value: string): string | null => {
    if (value && value.length < minLength) {
      return t?.("minLength", { minLength }) ?? `Minimum length is ${minLength} characters`;
    }
    return null;
  };

export const maxLengthValidation =
  (maxLength: number, t?: TranslateFn) =>
  (value: string): string | null => {
    if (value && value.length > maxLength) {
      return t?.("maxLength", { maxLength }) ?? `Maximum length is ${maxLength} characters`;
    }
    return null;
  };
