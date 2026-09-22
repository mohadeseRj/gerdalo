// Server-side cookie consent utilities
import { cookies } from "next/headers";

const CONSENT_COOKIE_NAME = "cookie_consent";
const CONSENT_DURATION = 12 * 30 * 24 * 60 * 60 * 1000; // 12 months
const CONSENT_VERSION = "2.0";

export async function getCookieConsent() {
  try {
    const cookieStore = await cookies();
    const consentCookie = cookieStore.get(CONSENT_COOKIE_NAME);
    if (!consentCookie) return null;
    const consent = JSON.parse(consentCookie.value);

    // Only accept v2.0 consent
    if (consent.version !== CONSENT_VERSION) return null;

    return consent;
  } catch (error) {
    console.error("Error parsing cookie consent:", error);
    return null;
  }
}

export async function shouldShowAnalytics() {
  const consent = await getCookieConsent();
  if (!consent || !consent.consentGiven) return false;
  const isExpired = Date.now() - consent.timestamp > CONSENT_DURATION;
  if (isExpired) return false;
  return consent.version === CONSENT_VERSION && consent.analytics === true;
}

export async function shouldShowClarity() {
  const consent = await getCookieConsent();
  if (!consent || !consent.consentGiven) return false;
  const isExpired = Date.now() - consent.timestamp > CONSENT_DURATION;
  if (isExpired) return false;
  return consent.version === CONSENT_VERSION && consent.analytics === true;
}

export async function shouldShowBanner() {
  const consent = await getCookieConsent();
  if (!consent || !consent.consentGiven) return true;
  const isExpired = Date.now() - consent.timestamp > CONSENT_DURATION;
  if (isExpired) return true;
  return consent.version !== CONSENT_VERSION;
}
