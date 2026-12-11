import { and, eq, inArray, isNull, or } from "drizzle-orm";
import { database } from "@/db/client";
import { commitments, conversations, participantBlocks, phoneShareConsents, privatePhoneContacts, users } from "@/db/schema";
import { decryptPhone, encryptPhone, formatBrazilianPhone, maskBrazilianPhone, normalizeBrazilianPhone } from "@/domain/phone-consent";
import { profileAccountAllowed } from "@/server/profile";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type PhoneConsentContext = { kind: "conversation" | "commitment"; id: string };
type PhoneConsentFailure = "invalid_context" | "forbidden" | "ineligible" | "blocked" | "invalid_phone" | "phone_required" | "storage_unavailable";

type ContextInfo = {
  kind: PhoneConsentContext["kind"];
  id: string;
  hirerUserId: string;
  workerUserId: string;
  status: string;
  eligible: boolean;
};

function contextConsentWhere(ownerUserId: string, context: PhoneConsentContext) {
  return context.kind === "conversation"
    ? and(eq(phoneShareConsents.ownerUserId, ownerUserId), eq(phoneShareConsents.conversationId, context.id))
    : and(eq(phoneShareConsents.ownerUserId, ownerUserId), eq(phoneShareConsents.commitmentId, context.id));
}

async function readContext(context: PhoneConsentContext): Promise<ContextInfo | null> {
  if (!UUID.test(context.id)) return null;
  const db = database();
  if (context.kind === "conversation") {
    const [row] = await db.select({
      id: conversations.id,
      hirerUserId: conversations.hirerUserId,
      workerUserId: conversations.workerUserId,
      status: conversations.status,
    }).from(conversations).where(eq(conversations.id, context.id)).limit(1);
    if (!row) return null;
    return { ...row, kind: context.kind, eligible: row.status === "aceita" };
  }
  const [row] = await db.select({
    id: commitments.id,
    hirerUserId: commitments.hirerUserId,
    workerUserId: commitments.workerUserId,
    status: commitments.status,
  }).from(commitments).where(eq(commitments.id, context.id)).limit(1);
  if (!row) return null;
  return { ...row, kind: context.kind, eligible: row.status === "confirmado" };
}

async function canAccessContext(userId: string, context: ContextInfo) {
  if (userId !== context.hirerUserId && userId !== context.workerUserId) return false;
  const db = database();
  const accounts = await db.select({ id: users.id, worker: users.worker, hirer: users.hirer, demo: users.demo })
    .from(users).where(inArray(users.id, [context.hirerUserId, context.workerUserId]));
  if (accounts.length !== 2 || accounts.some((account) => !profileAccountAllowed(account.demo))) return false;
  const hirer = accounts.find((account) => account.id === context.hirerUserId);
  const worker = accounts.find((account) => account.id === context.workerUserId);
  return Boolean(hirer?.hirer && worker?.worker);
}

async function pairIsBlocked(context: ContextInfo) {
  const db = database();
  const [block] = await db.select({ id: participantBlocks.id }).from(participantBlocks)
    .where(or(
      and(eq(participantBlocks.blockerUserId, context.hirerUserId), eq(participantBlocks.blockedUserId, context.workerUserId)),
      and(eq(participantBlocks.blockerUserId, context.workerUserId), eq(participantBlocks.blockedUserId, context.hirerUserId)),
    )).limit(1);
  return Boolean(block);
}

export async function getPhoneConsentView(userId: string, context: PhoneConsentContext) {
  let info: ContextInfo | null;
  try {
    info = await readContext(context);
  } catch {
    return null;
  }
  if (!info?.eligible || !(await canAccessContext(userId, info))) return null;
  const blocked = await pairIsBlocked(info);
  if (blocked) return { blocked: true as const };

  const counterpartUserId = userId === info.hirerUserId ? info.workerUserId : info.hirerUserId;
  const db = database();
  const [ownConsent] = await db.select({ id: phoneShareConsents.id })
    .from(phoneShareConsents).where(and(contextConsentWhere(userId, context), isNull(phoneShareConsents.revokedAt))).limit(1);
  const [ownContact] = await db.select({ encryptedPhone: privatePhoneContacts.encryptedPhone })
    .from(privatePhoneContacts).where(eq(privatePhoneContacts.userId, userId)).limit(1);
  const [otherConsent] = await db.select({ id: phoneShareConsents.id })
    .from(phoneShareConsents).where(and(contextConsentWhere(counterpartUserId, context), isNull(phoneShareConsents.revokedAt))).limit(1);
  const [otherContact] = await db.select({ encryptedPhone: privatePhoneContacts.encryptedPhone })
    .from(privatePhoneContacts).where(eq(privatePhoneContacts.userId, counterpartUserId)).limit(1);

  let ownMaskedPhone: string | null = null;
  let ownStorageAvailable = true;
  if (ownContact) {
    try { ownMaskedPhone = maskBrazilianPhone(decryptPhone(ownContact.encryptedPhone)); }
    catch { ownStorageAvailable = false; }
  }
  let counterpartPhone: string | null = null;
  let counterpartStorageAvailable = true;
  if (otherConsent) {
    if (!otherContact) counterpartStorageAvailable = false;
    else {
      try { counterpartPhone = formatBrazilianPhone(decryptPhone(otherContact.encryptedPhone)); }
      catch { counterpartStorageAvailable = false; }
    }
  }
  return {
    blocked: false as const,
    owner: {
      shared: Boolean(ownConsent),
      phoneExists: Boolean(ownContact),
      maskedPhone: ownMaskedPhone,
      storageAvailable: ownStorageAvailable,
    },
    counterpart: {
      shared: Boolean(otherConsent && counterpartPhone),
      phone: counterpartPhone,
      storageAvailable: counterpartStorageAvailable,
    },
  };
}

export async function savePhoneConsent(
  userId: string,
  context: PhoneConsentContext,
  input: string,
  share: boolean,
  now = new Date(),
): Promise<{ ok: true; shared: boolean } | { ok: false; code: PhoneConsentFailure }> {
  if (!UUID.test(context.id)) return { ok: false, code: "invalid_context" };
  const db = database();
  try {
    return await db.transaction(async (tx) => {
      const [actor] = await tx.select({ worker: users.worker, hirer: users.hirer, demo: users.demo })
        .from(users).where(eq(users.id, userId)).for("update").limit(1);
      if (!actor || !profileAccountAllowed(actor.demo)) return { ok: false as const, code: "forbidden" as const };

      const [row] = context.kind === "conversation"
        ? await tx.select({ id: conversations.id, hirerUserId: conversations.hirerUserId, workerUserId: conversations.workerUserId, status: conversations.status })
          .from(conversations).where(eq(conversations.id, context.id)).for("update").limit(1)
        : await tx.select({ id: commitments.id, hirerUserId: commitments.hirerUserId, workerUserId: commitments.workerUserId, status: commitments.status })
          .from(commitments).where(eq(commitments.id, context.id)).for("update").limit(1);
      if (!row) return { ok: false as const, code: "invalid_context" as const };
      const contextInfo = { ...row, kind: context.kind } as ContextInfo;
      if (context.kind === "conversation" && contextInfo.status !== "aceita") return { ok: false as const, code: "ineligible" as const };
      if (context.kind === "commitment" && contextInfo.status !== "confirmado") return { ok: false as const, code: "ineligible" as const };
      if (userId !== contextInfo.hirerUserId && userId !== contextInfo.workerUserId) return { ok: false as const, code: "forbidden" as const };

      const [owner, counterpart] = await Promise.all([
        tx.select({ id: users.id, worker: users.worker, hirer: users.hirer, demo: users.demo }).from(users).where(eq(users.id, contextInfo.hirerUserId)).limit(1),
        tx.select({ id: users.id, worker: users.worker, hirer: users.hirer, demo: users.demo }).from(users).where(eq(users.id, contextInfo.workerUserId)).limit(1),
      ]);
      if (!owner[0]?.hirer || !counterpart[0]?.worker || !profileAccountAllowed(owner[0].demo) || !profileAccountAllowed(counterpart[0].demo)) {
        return { ok: false as const, code: "forbidden" as const };
      }
      const [block] = await tx.select({ id: participantBlocks.id }).from(participantBlocks).where(or(
        and(eq(participantBlocks.blockerUserId, contextInfo.hirerUserId), eq(participantBlocks.blockedUserId, contextInfo.workerUserId)),
        and(eq(participantBlocks.blockerUserId, contextInfo.workerUserId), eq(participantBlocks.blockedUserId, contextInfo.hirerUserId)),
      )).limit(1);
      if (block && share) return { ok: false as const, code: "blocked" as const };

      const normalized = input.trim() ? normalizeBrazilianPhone(input) : null;
      if (input.trim() && !normalized) return { ok: false as const, code: "invalid_phone" as const };
      const [existingContact] = await tx.select({ encryptedPhone: privatePhoneContacts.encryptedPhone })
        .from(privatePhoneContacts).where(eq(privatePhoneContacts.userId, userId)).for("update").limit(1);
      let phoneAvailable = Boolean(existingContact);
      let phoneChanged = false;
      if (normalized) {
        if (existingContact) {
          const existingValue = decryptPhone(existingContact.encryptedPhone);
          phoneChanged = existingValue !== normalized;
        } else {
          phoneChanged = true;
        }
        if (phoneChanged) {
          const encryptedPhone = encryptPhone(normalized);
          await tx.insert(privatePhoneContacts).values({ userId, encryptedPhone, updatedAt: now })
            .onConflictDoUpdate({ target: privatePhoneContacts.userId, set: { encryptedPhone, updatedAt: now } });
          await tx.update(phoneShareConsents).set({ revokedAt: now }).where(and(
            eq(phoneShareConsents.ownerUserId, userId),
            isNull(phoneShareConsents.revokedAt),
          ));
          phoneAvailable = true;
        }
      } else if (share && existingContact) {
        decryptPhone(existingContact.encryptedPhone);
      }
      if (!phoneAvailable && share) return { ok: false as const, code: "phone_required" as const };

      const [consent] = await tx.select({ id: phoneShareConsents.id, revokedAt: phoneShareConsents.revokedAt })
        .from(phoneShareConsents).where(contextConsentWhere(userId, context)).for("update").limit(1);
      if (share) {
        if (consent) {
          await tx.update(phoneShareConsents).set({ grantedAt: now, revokedAt: null }).where(eq(phoneShareConsents.id, consent.id));
        } else {
          await tx.insert(phoneShareConsents).values({
            ownerUserId: userId,
            conversationId: context.kind === "conversation" ? context.id : null,
            commitmentId: context.kind === "commitment" ? context.id : null,
            grantedAt: now,
          });
        }
        return { ok: true as const, shared: true };
      }
      if (consent && !consent.revokedAt) await tx.update(phoneShareConsents).set({ revokedAt: now }).where(eq(phoneShareConsents.id, consent.id));
      return { ok: true as const, shared: false };
    });
  } catch (error) {
    if (error instanceof Error && (error.message === "contact_storage_unavailable" || error.message.includes("Unsupported state"))) {
      return { ok: false, code: "storage_unavailable" };
    }
    return { ok: false, code: "storage_unavailable" };
  }
}
