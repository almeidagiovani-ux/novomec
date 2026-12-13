import { boolean, check, date, doublePrecision, index, integer, pgTable, primaryKey, text, time, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export type ExperienceLevel = "iniciante" | "intermediario" | "experiente";
export type AvailabilityExceptionKind = "disponivel" | "indisponivel";

export const users = pgTable("users", {
  id: text().primaryKey().$defaultFn(() => crypto.randomUUID()),
  name: text(),
  email: text().unique(),
  emailVerified: timestamp({ mode: "date" }),
  image: text(),
  worker: boolean().notNull().default(false),
  hirer: boolean().notNull().default(false),
  demo: boolean().notNull().default(false),
  /** Recorte L: só vale junto com ADMIN_EMAILS na configuração do servidor. */
  admin: boolean().notNull().default(false),
  /** Suspensão pela moderação; a conta não entra e some das buscas. */
  suspendedAt: timestamp("suspended_at", { withTimezone: true, mode: "date" }),
  /** Exclusão pedida pela pessoa: dados pessoais apagados, histórico anonimizado. */
  deletedAt: timestamp("deleted_at", { withTimezone: true, mode: "date" }),
}, (table) => [
  check("users_at_most_one_mode", sql`not (${table.worker} and ${table.hirer})`),
]);

export const accounts = pgTable("accounts", {
  userId: text().notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text().$type<"oauth" | "oidc" | "email" | "webauthn">().notNull(),
  provider: text().notNull(),
  providerAccountId: text().notNull(),
  refresh_token: text(),
  access_token: text(),
  expires_at: integer(),
  token_type: text(),
  scope: text(),
  id_token: text(),
  session_state: text(),
}, (table) => [primaryKey({ columns: [table.provider, table.providerAccountId] })]);

export const sessions = pgTable("sessions", {
  sessionToken: text().primaryKey(),
  userId: text().notNull().references(() => users.id, { onDelete: "cascade" }),
  expires: timestamp({ mode: "date" }).notNull(),
});

export const profiles = pgTable("profiles", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  // Nullable for legacy rows created before profile registration timestamps were tracked.
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }),
  displayName: text("display_name"),
  city: text().notNull().default("Limeira"),
  neighborhood: text(),
  postalCode: text("postal_code"),
  street: text(),
  streetNumber: text("street_number"),
  complement: text(),
  state: text(),
  bio: text(),
  photoKey: text("photo_key"),
}, (table) => [
  check("profiles_display_name_length", sql`char_length(${table.displayName}) <= 80`),
  check("profiles_city_length", sql`char_length(${table.city}) between 1 and 80`),
  check("profiles_neighborhood_length", sql`${table.neighborhood} is null or char_length(${table.neighborhood}) <= 80`),
  check("profiles_bio_length", sql`${table.bio} is null or char_length(${table.bio}) <= 160`),
]);

export const establishments = pgTable("establishments", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  name: text().notNull(),
  city: text().notNull().default("Limeira"),
  neighborhood: text(),
  postalCode: text("postal_code"),
  street: text(),
  streetNumber: text("street_number"),
  complement: text(),
  state: text(),
}, (table) => [
  check("establishments_name_length", sql`char_length(${table.name}) between 1 and 100`),
  check("establishments_city_length", sql`char_length(${table.city}) between 1 and 80`),
  check("establishments_neighborhood_length", sql`${table.neighborhood} is null or char_length(${table.neighborhood}) <= 80`),
]);

export const functionCatalog = pgTable("function_catalog", {
  slug: text().primaryKey(),
  name: text().notNull().unique(),
  active: boolean().notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
}, (table) => [
  check("function_catalog_slug_format", sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
  index("function_catalog_active_order_idx").on(table.active, table.sortOrder),
]);

export const workerFunctions = pgTable("worker_functions", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  functionSlug: text("function_slug").notNull().references(() => functionCatalog.slug, { onDelete: "restrict" }),
  level: text().$type<ExperienceLevel>().notNull().default("iniciante"),
  active: boolean().notNull().default(true),
}, (table) => [
  primaryKey({ columns: [table.userId, table.functionSlug] }),
  check("worker_functions_level_check", sql`${table.level} in ('iniciante', 'intermediario', 'experiente')`),
  index("worker_functions_slug_active_idx").on(table.functionSlug, table.active),
]);

export const availabilityWindows = pgTable("availability_windows", {
  id: uuid().defaultRandom().primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  weekday: integer().notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  endsNextDay: boolean("ends_next_day").notNull().default(false),
}, (table) => [
  check("availability_windows_weekday_check", sql`${table.weekday} between 0 and 6`),
  check("availability_windows_interval_check", sql`(${table.endsNextDay} and ${table.startsAt} > ${table.endsAt}) or (not ${table.endsNextDay} and ${table.startsAt} < ${table.endsAt})`),
  unique("availability_windows_unique").on(table.userId, table.weekday, table.startsAt, table.endsAt),
  index("availability_windows_user_day_idx").on(table.userId, table.weekday),
]);

export const availabilityExceptions = pgTable("availability_exceptions", {
  id: uuid().defaultRandom().primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  date: date({ mode: "string" }).notNull(),
  kind: text().$type<AvailabilityExceptionKind>().notNull(),
  startsAt: time("starts_at"),
  endsAt: time("ends_at"),
  endsNextDay: boolean("ends_next_day").notNull().default(false),
}, (table) => [
  check("availability_exceptions_kind_check", sql`${table.kind} in ('disponivel', 'indisponivel')`),
  check("availability_exceptions_interval_check", sql`${table.startsAt} is null or (${table.endsAt} is not null and ((${table.endsNextDay} and ${table.startsAt} > ${table.endsAt}) or (not ${table.endsNextDay} and ${table.startsAt} < ${table.endsAt})))`),
  unique("availability_exceptions_user_date_unique").on(table.userId, table.date),
  index("availability_exceptions_date_idx").on(table.date),
]);

export type VacancyType = "diaria" | "fixa";
export type VacancyStatus = "aberta" | "cancelada" | "fechada_com_alguem";
export type VacancyInterestStatus = "ativo" | "retirado" | "selecionado";

export const vacancies = pgTable("vacancies", {
  id: uuid().defaultRandom().primaryKey(),
  ownerUserId: text("owner_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  type: text().$type<VacancyType>().notNull(),
  status: text().$type<VacancyStatus>().notNull().default("aberta"),
  capacity: integer().notNull().default(1),
  title: text().notNull(),
  functionSlug: text("function_slug").notNull().references(() => functionCatalog.slug, { onDelete: "restrict" }),
  description: text().notNull(),
  establishmentName: text("establishment_name").notNull(),
  city: text().notNull(),
  neighborhood: text().notNull(),
  workplaceAddress: text("workplace_address"),
  /** Recorte L: vaga ocultada pela moderação. */
  hiddenAt: timestamp("hidden_at", { withTimezone: true, mode: "date" }),
  latitude: doublePrecision(),
  longitude: doublePrecision(),
  workDate: date("work_date", { mode: "string" }).notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  endsNextDay: boolean("ends_next_day").notNull().default(false),
  amountCents: integer("amount_cents").notNull(),
  closesAt: timestamp("closes_at", { withTimezone: true, mode: "date" }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("vacancies_type_check", sql`${table.type} in ('diaria', 'fixa')`),
  check("vacancies_status_check", sql`${table.status} in ('aberta', 'cancelada', 'fechada_com_alguem')`),
  check("vacancies_capacity_check", sql`${table.capacity} between 1 and 100`),
  check("vacancies_title_length", sql`char_length(${table.title}) between 4 and 100`),
  check("vacancies_description_length", sql`char_length(${table.description}) between 20 and 1500`),
  check("vacancies_city_length", sql`char_length(${table.city}) between 1 and 80`),
  check("vacancies_neighborhood_length", sql`char_length(${table.neighborhood}) between 1 and 80`),
  check("vacancies_amount_check", sql`${table.amountCents} between 1 and 100000000`),
  check("vacancies_work_interval_check", sql`(${table.endsNextDay} and ${table.startsAt} > ${table.endsAt}) or (not ${table.endsNextDay} and ${table.startsAt} < ${table.endsAt})`),
  check("vacancies_latitude_check", sql`${table.latitude} is null or ${table.latitude} between -90 and 90`),
  check("vacancies_longitude_check", sql`${table.longitude} is null or ${table.longitude} between -180 and 180`),
  check("vacancies_public_address_coordinates_check", sql`(${table.workplaceAddress} is null and ${table.latitude} is null and ${table.longitude} is null) or (${table.workplaceAddress} is not null and ((${table.latitude} is null and ${table.longitude} is null) or (${table.latitude} is not null and ${table.longitude} is not null)))`),
  index("vacancies_open_expiry_idx").on(table.status, table.closesAt),
  index("vacancies_function_open_expiry_idx").on(table.functionSlug, table.status, table.closesAt),
  index("vacancies_city_neighborhood_idx").on(table.city, table.neighborhood, table.status),
  index("vacancies_owner_status_created_idx").on(table.ownerUserId, table.status, table.createdAt),
]);

export const vacancyInterests = pgTable("vacancy_interests", {
  id: uuid().defaultRandom().primaryKey(),
  vacancyId: uuid("vacancy_id").notNull().references(() => vacancies.id, { onDelete: "cascade" }),
  workerUserId: text("worker_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  status: text().$type<VacancyInterestStatus>().notNull().default("ativo"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("vacancy_interests_status_check", sql`${table.status} in ('ativo', 'retirado', 'selecionado')`),
  unique("vacancy_interests_vacancy_worker_unique").on(table.vacancyId, table.workerUserId),
  index("vacancy_interests_worker_status_updated_idx").on(table.workerUserId, table.status, table.updatedAt),
  index("vacancy_interests_vacancy_status_created_idx").on(table.vacancyId, table.status, table.createdAt),
]);

export type ConversationStatus = "solicitada" | "aceita" | "recusada" | "encerrada";
export type ConversationEventType = "solicitada" | "aceita" | "recusada" | "encerrada";

export const conversations = pgTable("conversations", {
  id: uuid().defaultRandom().primaryKey(),
  interestId: uuid("interest_id").notNull().references(() => vacancyInterests.id, { onDelete: "cascade" }),
  hirerUserId: text("hirer_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  workerUserId: text("worker_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  requestedByUserId: text("requested_by_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  status: text().$type<ConversationStatus>().notNull().default("solicitada"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  unique("conversations_interest_unique").on(table.interestId),
  check("conversations_status_check", sql`${table.status} in ('solicitada', 'aceita', 'recusada', 'encerrada')`),
  check("conversations_participants_check", sql`${table.hirerUserId} <> ${table.workerUserId}`),
  check("conversations_requester_check", sql`${table.requestedByUserId} in (${table.hirerUserId}, ${table.workerUserId})`),
  index("conversations_hirer_status_updated_idx").on(table.hirerUserId, table.status, table.updatedAt),
  index("conversations_worker_status_updated_idx").on(table.workerUserId, table.status, table.updatedAt),
]);

export const conversationEvents = pgTable("conversation_events", {
  id: uuid().defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  actorUserId: text("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  type: text().$type<ConversationEventType>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  unique("conversation_events_action_unique").on(table.conversationId, table.type),
  uniqueIndex("conversation_events_response_once_idx").on(table.conversationId).where(sql`${table.type} in ('aceita', 'recusada')`),
  check("conversation_events_type_check", sql`${table.type} in ('solicitada', 'aceita', 'recusada', 'encerrada')`),
  index("conversation_events_timeline_idx").on(table.conversationId, table.createdAt),
]);

export const conversationMessages = pgTable("conversation_messages", {
  id: uuid().defaultRandom().primaryKey(),
  conversationId: uuid("conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  senderUserId: text("sender_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  body: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("conversation_messages_body_length_check", sql`char_length(${table.body}) between 1 and 2000`),
  check("conversation_messages_body_trim_check", sql`${table.body} = btrim(${table.body})`),
  index("conversation_messages_cursor_idx").on(table.conversationId, table.createdAt, table.id),
  index("conversation_messages_sender_window_idx").on(table.conversationId, table.senderUserId, table.createdAt),
]);

export const participantBlocks = pgTable("participant_blocks", {
  id: uuid().defaultRandom().primaryKey(),
  blockerUserId: text("blocker_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  blockedUserId: text("blocked_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  sourceConversationId: uuid("source_conversation_id").notNull().references(() => conversations.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  unique("participant_blocks_pair_unique").on(table.blockerUserId, table.blockedUserId),
  check("participant_blocks_distinct_users_check", sql`${table.blockerUserId} <> ${table.blockedUserId}`),
  index("participant_blocks_source_conversation_idx").on(table.sourceConversationId),
  index("participant_blocks_reverse_pair_idx").on(table.blockedUserId, table.blockerUserId),
]);

export type CommitmentStatus = "aguardando_aceite" | "confirmado" | "cancelado_antes_inicio";
export type CommitmentEventType = "selecionado_pelo_contratante" | "aceito_pelo_profissional" | "cancelado_pelo_contratante" | "cancelado_pelo_profissional";

export const commitments = pgTable("commitments", {
  id: uuid().defaultRandom().primaryKey(),
  vacancyId: uuid("vacancy_id").notNull().references(() => vacancies.id, { onDelete: "restrict" }),
  interestId: uuid("interest_id").notNull().references(() => vacancyInterests.id, { onDelete: "restrict" }),
  hirerUserId: text("hirer_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  workerUserId: text("worker_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  status: text().$type<CommitmentStatus>().notNull().default("aguardando_aceite"),
  termsVersion: integer("terms_version").notNull().default(1),
  establishmentName: text("establishment_name").notNull(),
  workerDisplayName: text("worker_display_name").notNull(),
  type: text().$type<VacancyType>().notNull(),
  functionSlug: text("function_slug").notNull(),
  functionName: text("function_name").notNull(),
  workDate: date("work_date", { mode: "string" }).notNull(),
  startsAt: time("starts_at").notNull(),
  endsAt: time("ends_at").notNull(),
  endsNextDay: boolean("ends_next_day").notNull().default(false),
  workplaceLabel: text("workplace_label").notNull(),
  amountCents: integer("amount_cents").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true, mode: "date" }),
}, (table) => [
  unique("commitments_vacancy_unique").on(table.vacancyId),
  unique("commitments_interest_unique").on(table.interestId),
  check("commitments_status_check", sql`${table.status} in ('aguardando_aceite', 'confirmado', 'cancelado_antes_inicio')`),
  check("commitments_participants_check", sql`${table.hirerUserId} <> ${table.workerUserId}`),
  check("commitments_terms_version_check", sql`${table.termsVersion} > 0`),
  check("commitments_amount_check", sql`${table.amountCents} between 1 and 100000000`),
  check("commitments_interval_check", sql`(${table.endsNextDay} and ${table.startsAt} > ${table.endsAt}) or (not ${table.endsNextDay} and ${table.startsAt} < ${table.endsAt})`),
  check("commitments_confirmation_check", sql`(${table.status} = 'aguardando_aceite' and ${table.confirmedAt} is null) or (${table.status} = 'confirmado' and ${table.confirmedAt} is not null) or ${table.status} = 'cancelado_antes_inicio'`),
  index("commitments_hirer_status_work_idx").on(table.hirerUserId, table.status, table.workDate, table.startsAt),
  index("commitments_worker_status_work_idx").on(table.workerUserId, table.status, table.workDate, table.startsAt),
]);

export const commitmentEvents = pgTable("commitment_events", {
  id: uuid().defaultRandom().primaryKey(),
  commitmentId: uuid("commitment_id").notNull().references(() => commitments.id, { onDelete: "cascade" }),
  actorUserId: text("actor_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  type: text().$type<CommitmentEventType>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  unique("commitment_events_action_unique").on(table.commitmentId, table.type),
  uniqueIndex("commitment_events_cancel_once_idx").on(table.commitmentId).where(sql`${table.type} in ('cancelado_pelo_contratante', 'cancelado_pelo_profissional')`),
  check("commitment_events_type_check", sql`${table.type} in ('selecionado_pelo_contratante', 'aceito_pelo_profissional', 'cancelado_pelo_contratante', 'cancelado_pelo_profissional')`),
  index("commitment_events_timeline_idx").on(table.commitmentId, table.createdAt),
]);

// Recorte T (RENOVACAO_REV2 §6.4): um relato por lado e compromisso, cego até a revelação.
export type ShiftReportSide = "contratante" | "trabalhador";
export const shiftReports = pgTable("shift_reports", {
  id: uuid().defaultRandom().primaryKey(),
  commitmentId: uuid("commitment_id").notNull().references(() => commitments.id, { onDelete: "restrict" }),
  authorUserId: text("author_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  subjectUserId: text("subject_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  /** Lado de quem escreveu: contratante relata sobre o profissional e vice-versa. */
  side: text().$type<ShiftReportSide>().notNull(),
  attendance: text().$type<"compareceu" | "avisou" | "faltou">(),
  punctuality: text().$type<"sim" | "atrasou_pouco" | "atrasou_muito">(),
  asAgreed: text("as_agreed").$type<"sim" | "em_parte" | "nao">(),
  payment: text().$type<"sim" | "ainda_nao_venceu" | "nao">(),
  paymentDueDate: date("payment_due_date", { mode: "string" }),
  paymentAnsweredAt: timestamp("payment_answered_at", { withTimezone: true, mode: "date" }),
  functionAsAnnounced: text("function_as_announced").$type<"sim" | "nao">(),
  conditionsRespected: text("conditions_respected").$type<"sim" | "nao">(),
  /** Só a moderação vê, e só se houver denúncia. Nunca aparece para a outra parte. */
  privateComment: text("private_comment"),
  /** Peso do avaliador congelado no envio, a partir do histórico anterior ao aceite do compromisso. */
  raterWeight: doublePrecision("rater_weight").notNull(),
  formulaVersion: text("formula_version").notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  /** Recorte L: relato invalidado pela moderação a partir de denúncia (sem contestação). */
  invalidatedAt: timestamp("invalidated_at", { withTimezone: true, mode: "date" }),
}, (table) => [
  unique("shift_reports_commitment_author_unique").on(table.commitmentId, table.authorUserId),
  check("shift_reports_side_check", sql`${table.side} in ('contratante', 'trabalhador')`),
  check("shift_reports_people_check", sql`${table.authorUserId} <> ${table.subjectUserId}`),
  check("shift_reports_attendance_check", sql`${table.attendance} is null or ${table.attendance} in ('compareceu', 'avisou', 'faltou')`),
  check("shift_reports_punctuality_check", sql`${table.punctuality} is null or ${table.punctuality} in ('sim', 'atrasou_pouco', 'atrasou_muito')`),
  check("shift_reports_as_agreed_check", sql`${table.asAgreed} is null or ${table.asAgreed} in ('sim', 'em_parte', 'nao')`),
  check("shift_reports_payment_check", sql`${table.payment} is null or ${table.payment} in ('sim', 'ainda_nao_venceu', 'nao')`),
  check("shift_reports_yes_no_check", sql`(${table.functionAsAnnounced} is null or ${table.functionAsAnnounced} in ('sim', 'nao')) and (${table.conditionsRespected} is null or ${table.conditionsRespected} in ('sim', 'nao'))`),
  check("shift_reports_shape_check", sql`(${table.side} = 'contratante' and ${table.attendance} is not null and ${table.payment} is null and ${table.functionAsAnnounced} is null and ${table.conditionsRespected} is null and ((${table.attendance} = 'compareceu') = (${table.punctuality} is not null and ${table.asAgreed} is not null))) or (${table.side} = 'trabalhador' and ${table.attendance} is null and ${table.punctuality} is null and ${table.asAgreed} is null and ${table.payment} is not null and ${table.functionAsAnnounced} is not null and ${table.conditionsRespected} is not null)`),
  check("shift_reports_due_date_check", sql`(coalesce(${table.payment}, '') = 'ainda_nao_venceu') = (${table.paymentDueDate} is not null and ${table.paymentAnsweredAt} is null) or (${table.payment} in ('sim', 'nao') and ${table.paymentDueDate} is not null and ${table.paymentAnsweredAt} is not null)`),
  check("shift_reports_comment_length", sql`${table.privateComment} is null or char_length(${table.privateComment}) <= 500`),
  check("shift_reports_weight_check", sql`${table.raterWeight} in (0.5, 1)`),
  index("shift_reports_subject_idx").on(table.subjectUserId, table.side, table.submittedAt),
]);

export type ShiftReportContestStatus = "aberta" | "mantido" | "removido";
export const shiftReportContests = pgTable("shift_report_contests", {
  id: uuid().defaultRandom().primaryKey(),
  reportId: uuid("report_id").notNull().references(() => shiftReports.id, { onDelete: "restrict" }),
  contesterUserId: text("contester_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  reason: text().notNull(),
  status: text().$type<ShiftReportContestStatus>().notNull().default("aberta"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  decidedAt: timestamp("decided_at", { withTimezone: true, mode: "date" }),
  decidedByUserId: text("decided_by_user_id").references(() => users.id, { onDelete: "restrict" }),
  decisionReason: text("decision_reason"),
}, (table) => [
  unique("shift_report_contests_report_unique").on(table.reportId),
  check("shift_report_contests_status_check", sql`${table.status} in ('aberta', 'mantido', 'removido')`),
  check("shift_report_contests_reason_length", sql`char_length(${table.reason}) between 10 and 500`),
  check("shift_report_contests_decision_check", sql`(${table.status} = 'aberta' and ${table.decidedAt} is null and ${table.decidedByUserId} is null) or (${table.status} <> 'aberta' and ${table.decidedAt} is not null and ${table.decidedByUserId} is not null and ${table.decisionReason} is not null)`),
  index("shift_report_contests_status_idx").on(table.status, table.createdAt),
]);

// Recorte L (RENOVACAO_REV2 §6.5): aceite versionado, denúncias e trilha de moderação.
export const termsAcceptances = pgTable("terms_acceptances", {
  id: uuid().defaultRandom().primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  version: text().notNull(),
  acceptedAt: timestamp("accepted_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  unique("terms_acceptances_user_version_unique").on(table.userId, table.version),
]);

export type AbuseTargetKind = "vaga" | "perfil" | "conversa" | "relato";
export type AbuseReason = "golpe" | "assedio" | "informacao_falsa" | "discriminacao" | "outro";
export type AbuseReportStatus = "aberta" | "resolvida" | "descartada";
export const abuseReports = pgTable("abuse_reports", {
  id: uuid().defaultRandom().primaryKey(),
  reporterUserId: text("reporter_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  targetKind: text("target_kind").$type<AbuseTargetKind>().notNull(),
  targetId: text("target_id").notNull(),
  /** Dono do conteúdo denunciado, resolvido no servidor no momento da denúncia. */
  targetUserId: text("target_user_id").references(() => users.id, { onDelete: "restrict" }),
  reason: text().$type<AbuseReason>().notNull(),
  details: text(),
  /** Só para conversa: trecho anexado no envio (últimas mensagens). É o único texto da conversa que a moderação vê. */
  excerpt: text(),
  status: text().$type<AbuseReportStatus>().notNull().default("aberta"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true, mode: "date" }),
}, (table) => [
  check("abuse_reports_kind_check", sql`${table.targetKind} in ('vaga', 'perfil', 'conversa', 'relato')`),
  check("abuse_reports_reason_check", sql`${table.reason} in ('golpe', 'assedio', 'informacao_falsa', 'discriminacao', 'outro')`),
  check("abuse_reports_status_check", sql`${table.status} in ('aberta', 'resolvida', 'descartada')`),
  check("abuse_reports_details_length", sql`${table.details} is null or char_length(${table.details}) <= 500`),
  check("abuse_reports_excerpt_kind", sql`${table.excerpt} is null or ${table.targetKind} = 'conversa'`),
  check("abuse_reports_resolution_check", sql`(${table.status} = 'aberta') = (${table.resolvedAt} is null)`),
  uniqueIndex("abuse_reports_open_once_idx").on(table.reporterUserId, table.targetKind, table.targetId).where(sql`${table.status} = 'aberta'`),
  index("abuse_reports_status_created_idx").on(table.status, table.createdAt),
]);

export type ModerationActionType = "ocultar_vaga" | "suspender_conta" | "reativar_conta" | "invalidar_relato" | "manter_relato" | "encerrar_conversa" | "descartar_denuncia";
/** Trilha imutável: o banco recusa UPDATE, e DELETE só depois de 6 meses (R10). */
export const moderationActions = pgTable("moderation_actions", {
  id: uuid().defaultRandom().primaryKey(),
  adminUserId: text("admin_user_id").notNull().references(() => users.id, { onDelete: "restrict" }),
  action: text().$type<ModerationActionType>().notNull(),
  targetKind: text("target_kind").$type<AbuseTargetKind | "contestacao">().notNull(),
  targetId: text("target_id").notNull(),
  affectedUserId: text("affected_user_id").references(() => users.id, { onDelete: "restrict" }),
  abuseReportId: uuid("abuse_report_id").references(() => abuseReports.id, { onDelete: "restrict" }),
  contestId: uuid("contest_id").references(() => shiftReportContests.id, { onDelete: "restrict" }),
  reason: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("moderation_actions_action_check", sql`${table.action} in ('ocultar_vaga', 'suspender_conta', 'reativar_conta', 'invalidar_relato', 'manter_relato', 'encerrar_conversa', 'descartar_denuncia')`),
  check("moderation_actions_target_check", sql`${table.targetKind} in ('vaga', 'perfil', 'conversa', 'relato', 'contestacao')`),
  check("moderation_actions_reason_length", sql`char_length(${table.reason}) between 10 and 500`),
  index("moderation_actions_created_idx").on(table.createdAt),
]);

/** Aviso à pessoa afetada por uma ação de moderação (separado das notificações de domínio). */
export const moderationNotices = pgTable("moderation_notices", {
  id: uuid().defaultRandom().primaryKey(),
  recipientUserId: text("recipient_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  moderationActionId: uuid("moderation_action_id").notNull().references(() => moderationActions.id, { onDelete: "cascade" }),
  message: text().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
}, (table) => [
  unique("moderation_notices_once").on(table.recipientUserId, table.moderationActionId),
  index("moderation_notices_recipient_idx").on(table.recipientUserId, table.createdAt),
]);

export type InternalNotificationKind =
  | "candidatura_recebida"
  | "conversa_solicitada"
  | "conversa_aceita"
  | "conversa_recusada"
  | "conversa_encerrada"
  | "mensagem_recebida"
  | "compromisso_proposto"
  | "compromisso_confirmado"
  | "compromisso_cancelado";

export const internalNotifications = pgTable("internal_notifications", {
  id: uuid().defaultRandom().primaryKey(),
  recipientUserId: text("recipient_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  kind: text().$type<InternalNotificationKind>().notNull(),
  vacancyInterestId: uuid("vacancy_interest_id").references(() => vacancyInterests.id, { onDelete: "cascade" }),
  conversationEventId: uuid("conversation_event_id").references(() => conversationEvents.id, { onDelete: "cascade" }),
  conversationMessageId: uuid("conversation_message_id").references(() => conversationMessages.id, { onDelete: "cascade" }),
  commitmentEventId: uuid("commitment_event_id").references(() => commitmentEvents.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
}, (table) => [
  check("internal_notifications_kind_check", sql`${table.kind} in ('candidatura_recebida', 'conversa_solicitada', 'conversa_aceita', 'conversa_recusada', 'conversa_encerrada', 'mensagem_recebida', 'compromisso_proposto', 'compromisso_confirmado', 'compromisso_cancelado')`),
  check("internal_notifications_single_source_check", sql`num_nonnulls(${table.vacancyInterestId}, ${table.conversationEventId}, ${table.conversationMessageId}, ${table.commitmentEventId}) = 1`),
  check("internal_notifications_kind_source_check", sql`(${table.kind} = 'candidatura_recebida' and ${table.vacancyInterestId} is not null) or (${table.kind} in ('conversa_solicitada', 'conversa_aceita', 'conversa_recusada', 'conversa_encerrada') and ${table.conversationEventId} is not null) or (${table.kind} = 'mensagem_recebida' and ${table.conversationMessageId} is not null) or (${table.kind} in ('compromisso_proposto', 'compromisso_confirmado', 'compromisso_cancelado') and ${table.commitmentEventId} is not null)`),
  uniqueIndex("internal_notifications_interest_once_idx").on(table.recipientUserId, table.vacancyInterestId).where(sql`${table.vacancyInterestId} is not null`),
  uniqueIndex("internal_notifications_conversation_event_once_idx").on(table.recipientUserId, table.conversationEventId).where(sql`${table.conversationEventId} is not null`),
  uniqueIndex("internal_notifications_message_once_idx").on(table.recipientUserId, table.conversationMessageId).where(sql`${table.conversationMessageId} is not null`),
  uniqueIndex("internal_notifications_commitment_event_once_idx").on(table.recipientUserId, table.commitmentEventId).where(sql`${table.commitmentEventId} is not null`),
  index("internal_notifications_recipient_created_idx").on(table.recipientUserId, table.createdAt, table.id),
  index("internal_notifications_recipient_unread_idx").on(table.recipientUserId, table.createdAt).where(sql`${table.readAt} is null`),
]);

export type PushDeliveryStatus = "pending" | "delivered" | "invalid_subscription" | "expired" | "exhausted";

export const webPushSubscriptions = pgTable("web_push_subscriptions", {
  id: uuid().defaultRandom().primaryKey(),
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  endpointHash: text("endpoint_hash").notNull(),
  encryptedSubscription: text("encrypted_subscription").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
}, (table) => [
  check("web_push_subscriptions_hash_check", sql`char_length(${table.endpointHash}) = 64`),
  check("web_push_subscriptions_ciphertext_check", sql`char_length(${table.encryptedSubscription}) between 64 and 4096`),
  uniqueIndex("web_push_subscriptions_endpoint_hash_idx").on(table.endpointHash),
  index("web_push_subscriptions_user_active_idx").on(table.userId, table.createdAt).where(sql`${table.revokedAt} is null`),
]);

export const webPushOutbox = pgTable("web_push_outbox", {
  id: uuid().defaultRandom().primaryKey(),
  notificationId: uuid("notification_id").notNull().references(() => internalNotifications.id, { onDelete: "cascade" }),
  subscriptionId: uuid("subscription_id").notNull().references(() => webPushSubscriptions.id, { onDelete: "cascade" }),
  status: text().$type<PushDeliveryStatus>().notNull().default("pending"),
  attempts: integer().notNull().default(0),
  availableAt: timestamp("available_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
  lockedUntil: timestamp("locked_until", { withTimezone: true, mode: "date" }),
  deliveredAt: timestamp("delivered_at", { withTimezone: true, mode: "date" }),
  failureCode: text("failure_code"),
  createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("web_push_outbox_status_check", sql`${table.status} in ('pending', 'delivered', 'invalid_subscription', 'expired', 'exhausted')`),
  check("web_push_outbox_attempts_check", sql`${table.attempts} between 0 and 3`),
  check("web_push_outbox_failure_code_check", sql`${table.failureCode} is null or ${table.failureCode} in ('temporary_failure', 'invalid_subscription', 'invalid_encrypted_subscription')`),
  uniqueIndex("web_push_outbox_notification_subscription_once_idx").on(table.notificationId, table.subscriptionId),
  index("web_push_outbox_pending_idx").on(table.availableAt, table.createdAt).where(sql`${table.status} = 'pending'`),
]);

export const privatePhoneContacts = pgTable("private_phone_contacts", {
  userId: text("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  encryptedPhone: text("encrypted_phone").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
}, (table) => [
  check("private_phone_contacts_ciphertext_length_check", sql`char_length(${table.encryptedPhone}) between 32 and 256`),
]);

export const phoneShareConsents = pgTable("phone_share_consents", {
  id: uuid().defaultRandom().primaryKey(),
  ownerUserId: text("owner_user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  conversationId: uuid("conversation_id").references(() => conversations.id, { onDelete: "cascade" }),
  commitmentId: uuid("commitment_id").references(() => commitments.id, { onDelete: "cascade" }),
  grantedAt: timestamp("granted_at", { withTimezone: true, mode: "date" }).notNull(),
  revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
}, (table) => [
  check("phone_share_consents_single_context_check", sql`(${table.conversationId} is not null and ${table.commitmentId} is null) or (${table.conversationId} is null and ${table.commitmentId} is not null)`),
  check("phone_share_consents_revoked_after_grant_check", sql`${table.revokedAt} is null or ${table.revokedAt} >= ${table.grantedAt}`),
  uniqueIndex("phone_share_consents_owner_conversation_unique_idx").on(table.ownerUserId, table.conversationId).where(sql`${table.conversationId} is not null`),
  uniqueIndex("phone_share_consents_owner_commitment_unique_idx").on(table.ownerUserId, table.commitmentId).where(sql`${table.commitmentId} is not null`),
  index("phone_share_consents_active_owner_idx").on(table.ownerUserId, table.revokedAt),
]);

export const vacancyActionLimits = pgTable("vacancy_action_limits", {
  userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  action: text().$type<"publish_vacancy" | "express_interest">().notNull(),
  windowEndsAt: timestamp("window_ends_at", { withTimezone: true, mode: "date" }).notNull(),
  used: integer().notNull(),
}, (table) => [
  primaryKey({ columns: [table.userId, table.action] }),
  check("vacancy_action_limits_action_check", sql`${table.action} in ('publish_vacancy', 'express_interest')`),
  check("vacancy_action_limits_used_check", sql`${table.used} > 0`),
]);
