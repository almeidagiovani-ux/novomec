// Use exact mailbox addresses. Do not fold plus tags, dots, or provider aliases.
function normalizeEmail(value: unknown): string | null {
  if (typeof value !== "string" || /[^\x20-\x7e\t]/.test(value)) return null;
  const normalized = value.trim().toLowerCase();
  const [local, domain, ...rest] = normalized.split("@");
  if (!local || !domain || rest.length || normalized.length > 254 || local.length > 64) return null;
  if (!/^[a-z0-9_+%-]+(?:\.[a-z0-9_+%-]+)*$/.test(local)) return null;
  if (!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(domain)) return null;
  return normalized;
}

export function parseGoogleAllowedEmails(value: string | undefined): ReadonlySet<string> | null {
  if (!value) return null;
  const emails = new Set<string>();
  for (const entry of value.split(",")) {
    const email = normalizeEmail(entry);
    if (!email) return null;
    emails.add(email);
  }
  return emails;
}

export function isGoogleProfileAllowed(
  profile: { sub?: unknown; email?: unknown; email_verified?: unknown } | undefined,
  providerAccountId: string,
  allowedEmails: ReadonlySet<string>,
): boolean {
  if (!isVerifiedGoogleProfile(profile, providerAccountId)) return false;
  const email = normalizeEmail(profile?.email);
  return email !== null && allowedEmails.has(email);
}

export function isVerifiedGoogleProfile(
  profile: { sub?: unknown; email?: unknown; email_verified?: unknown } | undefined,
  providerAccountId: string,
) {
  return Boolean(providerAccountId && profile?.sub === providerAccountId && profile.email_verified === true && normalizeEmail(profile.email));
}
