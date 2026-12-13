import { parseGoogleAllowedEmails } from "./google-allowlist.ts";

export const TERMS_VERSION = "2026-12-12.1";
export const termsCookie = "freelimeira.terms-version";

export function privacyContact(value: string | undefined) {
  const emails = parseGoogleAllowedEmails(value);
  return emails?.size === 1 ? [...emails][0] ?? null : null;
}

export function legalDocumentsPublished(env: Record<string, string | undefined>) {
  return env.LEGAL_DOCUMENTS_VERSION === TERMS_VERSION && privacyContact(env.PRIVACY_CONTACT_EMAIL) !== null;
}
