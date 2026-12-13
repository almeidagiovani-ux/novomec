import { and, asc, count, desc, eq, gte, inArray, isNull, lt, or } from "drizzle-orm";
import { database } from "@/db/client";
import { commitments, conversationEvents, conversationMessages, conversations, functionCatalog, participantBlocks, phoneShareConsents, profiles, users, vacancies, vacancyInterests } from "@/db/schema";
import { conversationRequestBlockReason, conversationTransitionBlockReason } from "@/domain/conversation-rules";
import { profileAccountAllowed } from "@/server/profile";
import { insertNotificationWithPush } from "@/server/push-outbox";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const MESSAGE_MAX_LENGTH = 2000;
export const MESSAGE_PAGE_SIZE = 30;
export const MESSAGE_RATE_WINDOW_MS = 60_000;
export const MESSAGE_RATE_LIMIT = 20;

function validId(value: string) {
  return UUID.test(value);
}

export async function requestConversationForInterest(userId: string, interestId: string, now = new Date()) {
  if (!validId(interestId)) return { ok: false as const, reason: "Candidatura inválida." };
  const db = database();
  return db.transaction(async (tx) => {
    const [interest] = await tx.select({
      id: vacancyInterests.id,
      status: vacancyInterests.status,
      workerUserId: vacancyInterests.workerUserId,
      hirerUserId: vacancies.ownerUserId,
    }).from(vacancyInterests)
      .innerJoin(vacancies, eq(vacancies.id, vacancyInterests.vacancyId))
      .where(eq(vacancyInterests.id, interestId))
      .for("update", { of: vacancyInterests })
      .limit(1);
    if (!interest) return { ok: false as const, reason: "Esta candidatura não foi encontrada." };

    const blockReason = conversationRequestBlockReason({
      interestStatus: interest.status,
      hirerUserId: interest.hirerUserId,
      workerUserId: interest.workerUserId,
      actorUserId: userId,
    });
    if (blockReason) return { ok: false as const, reason: blockReason };

    const [actor] = await tx.select({ worker: users.worker, hirer: users.hirer, demo: users.demo })
      .from(users).where(eq(users.id, userId)).limit(1);
    const actorIsHirer = userId === interest.hirerUserId;
    if (!actor || !profileAccountAllowed(actor.demo) || (actorIsHirer ? !actor.hirer : !actor.worker)) {
      return { ok: false as const, reason: "Seu modo de conta precisa corresponder à sua participação na candidatura para solicitar uma conversa." };
    }

    const [existing] = await tx.select({ id: conversations.id }).from(conversations)
      .where(eq(conversations.interestId, interestId)).limit(1);
    if (existing) return { ok: true as const, conversationId: existing.id, created: false };

    const [created] = await tx.insert(conversations).values({
      interestId,
      hirerUserId: interest.hirerUserId,
      workerUserId: interest.workerUserId,
      requestedByUserId: userId,
      status: "solicitada",
      createdAt: now,
      updatedAt: now,
    }).returning({ id: conversations.id });
    if (!created) return { ok: false as const, reason: "Não foi possível criar a solicitação. Tente novamente." };

    const [event] = await tx.insert(conversationEvents).values({
      conversationId: created.id,
      actorUserId: userId,
      type: "solicitada",
      createdAt: now,
    }).returning({ id: conversationEvents.id });
    if (event) await insertNotificationWithPush(tx, {
      recipientUserId: userId === interest.hirerUserId ? interest.workerUserId : interest.hirerUserId,
      kind: "conversa_solicitada",
      conversationEventId: event.id,
      createdAt: now,
    });
    return { ok: true as const, conversationId: created.id, created: true };
  });
}

export async function transitionConversation(
  userId: string,
  conversationId: string,
  action: "aceitar" | "recusar" | "encerrar",
  now = new Date(),
) {
  if (!validId(conversationId)) return { ok: false as const, reason: "Conversa inválida." };
  const db = database();
  return db.transaction(async (tx) => {
    const [conversation] = await tx.select({
      id: conversations.id,
      interestId: conversations.interestId,
      hirerUserId: conversations.hirerUserId,
      workerUserId: conversations.workerUserId,
      requestedByUserId: conversations.requestedByUserId,
      status: conversations.status,
    }).from(conversations)
      .where(eq(conversations.id, conversationId))
      .for("update")
      .limit(1);
    if (!conversation) return { ok: false as const, reason: "Esta conversa não foi encontrada." };

    const blockReason = conversationTransitionBlockReason({
      ...conversation,
      actorUserId: userId,
      action,
    });
    if (blockReason) return { ok: false as const, reason: blockReason };

    const [actor] = await tx.select({ worker: users.worker, hirer: users.hirer, demo: users.demo })
      .from(users).where(eq(users.id, userId)).limit(1);
    const actorIsHirer = userId === conversation.hirerUserId;
    if (!actor || !profileAccountAllowed(actor.demo) || (actorIsHirer ? !actor.hirer : !actor.worker)) {
      return { ok: false as const, reason: "Seu modo de conta precisa corresponder à sua participação na candidatura para alterar esta conversa." };
    }
    if (action === "aceitar" && await hasParticipantBlock(tx as unknown as ReturnType<typeof database>, conversation.hirerUserId, conversation.workerUserId)) {
      return { ok: false as const, reason: "O envio está bloqueado entre estas contas." };
    }

    const nextStatus = action === "aceitar" ? "aceita" : action === "recusar" ? "recusada" : "encerrada";
    await tx.update(conversations).set({ status: nextStatus, updatedAt: now })
      .where(eq(conversations.id, conversationId));
    const [event] = await tx.insert(conversationEvents).values({
      conversationId,
      actorUserId: userId,
      type: nextStatus,
      createdAt: now,
    }).returning({ id: conversationEvents.id });
    if (event) await insertNotificationWithPush(tx, {
      recipientUserId: userId === conversation.hirerUserId ? conversation.workerUserId : conversation.hirerUserId,
      kind: nextStatus === "aceita" ? "conversa_aceita" : nextStatus === "recusada" ? "conversa_recusada" : "conversa_encerrada",
      conversationEventId: event.id,
      createdAt: now,
    });
    return { ok: true as const, conversationId };
  });
}

export async function getConversationForParticipant(userId: string, conversationId: string) {
  if (!validId(conversationId)) return null;
  const db = database();
  const [conversation] = await db.select({
    id: conversations.id,
    interestId: conversations.interestId,
    hirerUserId: conversations.hirerUserId,
    workerUserId: conversations.workerUserId,
    requestedByUserId: conversations.requestedByUserId,
    status: conversations.status,
    createdAt: conversations.createdAt,
    updatedAt: conversations.updatedAt,
    vacancyTitle: vacancies.title,
    functionName: functionCatalog.name,
    establishmentName: vacancies.establishmentName,
    workerDisplayName: profiles.displayName,
  }).from(conversations)
    .innerJoin(vacancyInterests, eq(vacancyInterests.id, conversations.interestId))
    .innerJoin(vacancies, eq(vacancies.id, vacancyInterests.vacancyId))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
    .leftJoin(profiles, eq(profiles.userId, conversations.workerUserId))
    .where(and(
      eq(conversations.id, conversationId),
      eq(vacancyInterests.workerUserId, conversations.workerUserId),
      eq(vacancies.ownerUserId, conversations.hirerUserId),
      or(eq(conversations.hirerUserId, userId), eq(conversations.workerUserId, userId)),
    ))
    .limit(1);
  if (!conversation) return null;

  const events = await db.select({
    actorUserId: conversationEvents.actorUserId,
    type: conversationEvents.type,
    createdAt: conversationEvents.createdAt,
  }).from(conversationEvents)
    .where(eq(conversationEvents.conversationId, conversationId))
    .orderBy(asc(conversationEvents.createdAt), asc(conversationEvents.id));

  const [block] = await db.select({ id: participantBlocks.id }).from(participantBlocks)
    .where(or(
      and(eq(participantBlocks.blockerUserId, conversation.hirerUserId), eq(participantBlocks.blockedUserId, conversation.workerUserId)),
      and(eq(participantBlocks.blockerUserId, conversation.workerUserId), eq(participantBlocks.blockedUserId, conversation.hirerUserId)),
    )).limit(1);

  return {
    ...conversation,
    workerDisplayName: conversation.workerDisplayName ?? "Conta excluída",
    side: conversation.hirerUserId === userId ? "contratante" as const : "trabalhador" as const,
    requesterSide: conversation.requestedByUserId === conversation.hirerUserId ? "contratante" as const : "trabalhador" as const,
    isBlocked: Boolean(block),
    events: events.map((event) => ({
      type: event.type,
      createdAt: event.createdAt,
      actorSide: event.actorUserId === conversation.hirerUserId ? "contratante" as const : "trabalhador" as const,
    })),
  };
}

export async function conversationByInterestForParticipant(userId: string, interestId: string) {
  if (!validId(interestId)) return null;
  const [conversation] = await database().select({
    id: conversations.id,
    status: conversations.status,
    requestedByUserId: conversations.requestedByUserId,
  }).from(conversations)
    .where(and(
      eq(conversations.interestId, interestId),
      or(eq(conversations.hirerUserId, userId), eq(conversations.workerUserId, userId)),
    ))
    .limit(1);
  return conversation ?? null;
}

function isParticipant(userId: string, conversation: { hirerUserId: string; workerUserId: string }) {
  return userId === conversation.hirerUserId || userId === conversation.workerUserId;
}

async function participantCanUseConversation(db: ReturnType<typeof database>, userId: string, conversation: { hirerUserId: string; workerUserId: string }) {
  if (!isParticipant(userId, conversation)) return false;
  const [actor] = await db.select({ worker: users.worker, hirer: users.hirer, demo: users.demo })
    .from(users).where(eq(users.id, userId)).limit(1);
  const actorIsHirer = userId === conversation.hirerUserId;
  return Boolean(actor && profileAccountAllowed(actor.demo) && (actorIsHirer ? actor.hirer : actor.worker));
}

async function hasParticipantBlock(db: ReturnType<typeof database>, firstUserId: string, secondUserId: string) {
  const [block] = await db.select({ id: participantBlocks.id }).from(participantBlocks).where(or(
    and(eq(participantBlocks.blockerUserId, firstUserId), eq(participantBlocks.blockedUserId, secondUserId)),
    and(eq(participantBlocks.blockerUserId, secondUserId), eq(participantBlocks.blockedUserId, firstUserId)),
  )).limit(1);
  return Boolean(block);
}

function encodeMessageCursor(createdAt: Date, id: string) {
  return Buffer.from(`${createdAt.toISOString()}|${id}`).toString("base64url");
}

function decodeMessageCursor(cursor: string) {
  if (cursor.length > 160 || !/^[A-Za-z0-9_-]+$/.test(cursor)) return null;
  try {
    const decoded = Buffer.from(cursor, "base64url").toString("utf8");
    const separator = decoded.lastIndexOf("|");
    if (separator < 0) return null;
    const createdAt = new Date(decoded.slice(0, separator));
    const id = decoded.slice(separator + 1);
    if (!Number.isFinite(createdAt.getTime()) || !validId(id)) return null;
    return { createdAt, id };
  } catch {
    return null;
  }
}

export async function sendConversationMessage(userId: string, conversationId: string, input: string, now = new Date()) {
  if (!validId(conversationId)) return { ok: false as const, code: "invalid" as const };
  const body = input.normalize("NFC").replace(/\r\n?/g, "\n").trim();
  if (!body || body.length > MESSAGE_MAX_LENGTH || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(body)) {
    return { ok: false as const, code: "validation" as const };
  }

  const db = database();
  return db.transaction(async (tx) => {
    const [conversation] = await tx.select({
      id: conversations.id,
      hirerUserId: conversations.hirerUserId,
      workerUserId: conversations.workerUserId,
      status: conversations.status,
    }).from(conversations).where(eq(conversations.id, conversationId)).for("update").limit(1);
    if (!conversation || !await participantCanUseConversation(tx as unknown as ReturnType<typeof database>, userId, conversation)) {
      return { ok: false as const, code: "forbidden" as const };
    }
    if (conversation.status !== "aceita") return { ok: false as const, code: "inactive" as const };
    if (await hasParticipantBlock(tx as unknown as ReturnType<typeof database>, conversation.hirerUserId, conversation.workerUserId)) {
      return { ok: false as const, code: "blocked" as const };
    }

    const windowStart = new Date(now.getTime() - MESSAGE_RATE_WINDOW_MS);
    const [sent] = await tx.select({ value: count() }).from(conversationMessages).where(and(
      eq(conversationMessages.conversationId, conversationId),
      eq(conversationMessages.senderUserId, userId),
      gte(conversationMessages.createdAt, windowStart),
    ));
    if ((sent?.value ?? 0) >= MESSAGE_RATE_LIMIT) return { ok: false as const, code: "rate" as const };

    const [message] = await tx.insert(conversationMessages).values({
      conversationId,
      senderUserId: userId,
      body,
      createdAt: now,
    }).returning({ id: conversationMessages.id, body: conversationMessages.body, createdAt: conversationMessages.createdAt });
    if (!message) return { ok: false as const, code: "error" as const };
    await insertNotificationWithPush(tx, {
      recipientUserId: userId === conversation.hirerUserId ? conversation.workerUserId : conversation.hirerUserId,
      kind: "mensagem_recebida",
      conversationMessageId: message.id,
      createdAt: now,
    });
    await tx.update(conversations).set({ updatedAt: now }).where(eq(conversations.id, conversationId));
    return { ok: true as const, message };
  });
}

export async function getMessagesForParticipant(userId: string, conversationId: string, before?: string) {
  if (!validId(conversationId)) return null;
  const cursor = before ? decodeMessageCursor(before) : null;
  if (before && !cursor) return { messages: [], olderCursor: null, hasOlder: false, invalidCursor: true };
  const db = database();
  const [conversation] = await db.select({
    id: conversations.id,
    hirerUserId: conversations.hirerUserId,
    workerUserId: conversations.workerUserId,
  }).from(conversations).where(eq(conversations.id, conversationId)).limit(1);
  if (!conversation || !await participantCanUseConversation(db, userId, conversation)) return null;

  const conditions = [eq(conversationMessages.conversationId, conversationId)];
  if (cursor) conditions.push(or(
    lt(conversationMessages.createdAt, cursor.createdAt),
    and(eq(conversationMessages.createdAt, cursor.createdAt), lt(conversationMessages.id, cursor.id)),
  )!);
  const rows = await db.select({
    id: conversationMessages.id,
    senderUserId: conversationMessages.senderUserId,
    body: conversationMessages.body,
    createdAt: conversationMessages.createdAt,
  }).from(conversationMessages).where(and(...conditions))
    .orderBy(desc(conversationMessages.createdAt), desc(conversationMessages.id))
    .limit(MESSAGE_PAGE_SIZE + 1);
  const hasOlder = rows.length > MESSAGE_PAGE_SIZE;
  const page = rows.slice(0, MESSAGE_PAGE_SIZE);
  const oldest = page.at(-1);
  return {
    messages: page.reverse().map((message) => ({ ...message, side: message.senderUserId === userId ? "you" as const : "other" as const })),
    olderCursor: hasOlder && oldest ? encodeMessageCursor(oldest.createdAt, oldest.id) : null,
    hasOlder,
    invalidCursor: false,
  };
}

export async function listConversationsForParticipant(userId: string) {
  const db = database();
  const rows = await db.select({
    id: conversations.id,
    hirerUserId: conversations.hirerUserId,
    workerUserId: conversations.workerUserId,
    requestedByUserId: conversations.requestedByUserId,
    status: conversations.status,
    updatedAt: conversations.updatedAt,
    vacancyTitle: vacancies.title,
    functionName: functionCatalog.name,
    establishmentName: vacancies.establishmentName,
    workerDisplayName: profiles.displayName,
  }).from(conversations)
    .innerJoin(vacancyInterests, eq(vacancyInterests.id, conversations.interestId))
    .innerJoin(vacancies, eq(vacancies.id, vacancyInterests.vacancyId))
    .innerJoin(functionCatalog, eq(functionCatalog.slug, vacancies.functionSlug))
    .leftJoin(profiles, eq(profiles.userId, conversations.workerUserId))
    .where(or(eq(conversations.hirerUserId, userId), eq(conversations.workerUserId, userId)))
    .orderBy(desc(conversations.updatedAt), desc(conversations.id)).limit(50);
  const [actor] = await db.select({ demo: users.demo, worker: users.worker, hirer: users.hirer }).from(users).where(eq(users.id, userId)).limit(1);
  if (!actor || !profileAccountAllowed(actor.demo) || (!actor.worker && !actor.hirer)) return [];
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    updatedAt: row.updatedAt,
    vacancyTitle: row.vacancyTitle,
    functionName: row.functionName,
    establishmentName: row.establishmentName,
    side: row.hirerUserId === userId ? "contratante" as const : "trabalhador" as const,
    requesterSide: row.requestedByUserId === row.hirerUserId ? "contratante" as const : "trabalhador" as const,
    counterpart: row.hirerUserId === userId ? row.workerDisplayName ?? "Conta excluída" : row.establishmentName,
  }));
}

export async function blockConversationParticipant(userId: string, conversationId: string, now = new Date()) {
  if (!validId(conversationId)) return { ok: false as const, code: "invalid" as const };
  const db = database();
  return db.transaction(async (tx) => {
    const [conversation] = await tx.select({
      id: conversations.id,
      hirerUserId: conversations.hirerUserId,
      workerUserId: conversations.workerUserId,
      status: conversations.status,
    }).from(conversations).where(eq(conversations.id, conversationId)).for("update").limit(1);
    if (!conversation || !await participantCanUseConversation(tx as unknown as ReturnType<typeof database>, userId, conversation)) {
      return { ok: false as const, code: "forbidden" as const };
    }
    if (conversation.status !== "aceita") return { ok: false as const, code: "inactive" as const };
    const [existing] = await tx.select({ id: participantBlocks.id }).from(participantBlocks).where(or(
      and(eq(participantBlocks.blockerUserId, conversation.hirerUserId), eq(participantBlocks.blockedUserId, conversation.workerUserId)),
      and(eq(participantBlocks.blockerUserId, conversation.workerUserId), eq(participantBlocks.blockedUserId, conversation.hirerUserId)),
    )).limit(1);
    if (existing) return { ok: true as const, created: false };
    const otherUserId = userId === conversation.hirerUserId ? conversation.workerUserId : conversation.hirerUserId;
    await tx.insert(participantBlocks).values({
      blockerUserId: userId,
      blockedUserId: otherUserId,
      sourceConversationId: conversationId,
      createdAt: now,
    }).onConflictDoNothing({ target: [participantBlocks.blockerUserId, participantBlocks.blockedUserId] });
    const pairConversations = await tx.select({ id: conversations.id }).from(conversations).where(and(
      eq(conversations.hirerUserId, conversation.hirerUserId),
      eq(conversations.workerUserId, conversation.workerUserId),
    ));
    const pairCommitments = await tx.select({ id: commitments.id }).from(commitments).where(and(
      eq(commitments.hirerUserId, conversation.hirerUserId),
      eq(commitments.workerUserId, conversation.workerUserId),
    ));
    const consentContexts = [
      ...(pairConversations.length ? [inArray(phoneShareConsents.conversationId, pairConversations.map((item) => item.id))] : []),
      ...(pairCommitments.length ? [inArray(phoneShareConsents.commitmentId, pairCommitments.map((item) => item.id))] : []),
    ];
    if (consentContexts.length) {
      await tx.update(phoneShareConsents).set({ revokedAt: now }).where(and(
        isNull(phoneShareConsents.revokedAt),
        or(...consentContexts),
      ));
    }
    return { ok: true as const, created: true };
  });
}
