export const TERMS_VERSION = "1.0";
export const PRIVACY_VERSION = "1.0";

export const COOKIE_STORAGE_KEY = "crackly:cookie_pref";
export const COOKIE_EVENT_NAME = "crackly:cookie-pref-updated";
export const PENDING_CONSENT_KEY = "crackly:pending_consent";

export type CookiePref = "essential_only" | "accepted_all";

export interface PendingConsentPayload {
  termsVersion: string;
  privacyVersion: string;
  acceptedAt: string;
  dateOfBirth: string | null;
  parentEmail: string | null;
}

export function safeRedirectPath(
  raw: string | null | undefined,
  fallback = "/"
): string {
  if (!raw || typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.includes("\\")
  ) {
    return fallback;
  }
  return trimmed;
}

export function isValidEmail(raw: string): boolean {
  const value = raw.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value);
}

/**
 * Computes whether a YYYY-MM-DD date of birth corresponds to under 18 years old.
 * Mirrors Postgres guard: date_of_birth > (current_date - interval '18 years')::date
 */
export function computeIsMinorFromDob(dob: string): boolean | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dob.trim());
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const parsed = new Date(year, month - 1, day);
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null;
  }

  const now = new Date();
  if (parsed > now || year < 1920) return null;

  const cutoffYear = now.getFullYear() - 18;
  const cutoffMonth = String(now.getMonth() + 1).padStart(2, "0");
  const cutoffDay = String(now.getDate()).padStart(2, "0");
  const cutoffStr = `${cutoffYear}-${cutoffMonth}-${cutoffDay}`;

  return dob.trim() > cutoffStr;
}

/**
 * Optional Indian mobile contact normalizer (unverified in Phase 1).
 * Empty input is valid; non-empty input must be a valid 10-digit Indian mobile number.
 */
export function normalizeOptionalIndianPhone(raw: string): {
  value: string | null;
  valid: boolean;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { value: null, valid: true };

  let digits = trimmed.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  if (/^[6-9]\d{9}$/.test(digits)) {
    return { value: `+91${digits}`, valid: true };
  }
  return { value: null, valid: false };
}