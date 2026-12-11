CREATE TABLE "internal_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"recipient_user_id" text NOT NULL,
	"kind" text NOT NULL,
	"vacancy_interest_id" uuid,
	"conversation_event_id" uuid,
	"conversation_message_id" uuid,
	"commitment_event_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone,
	CONSTRAINT "internal_notifications_kind_check" CHECK ("internal_notifications"."kind" in ('candidatura_recebida', 'conversa_solicitada', 'conversa_aceita', 'conversa_recusada', 'conversa_encerrada', 'mensagem_recebida', 'compromisso_proposto', 'compromisso_confirmado', 'compromisso_cancelado')),
	CONSTRAINT "internal_notifications_single_source_check" CHECK (num_nonnulls("internal_notifications"."vacancy_interest_id", "internal_notifications"."conversation_event_id", "internal_notifications"."conversation_message_id", "internal_notifications"."commitment_event_id") = 1),
	CONSTRAINT "internal_notifications_kind_source_check" CHECK (("internal_notifications"."kind" = 'candidatura_recebida' and "internal_notifications"."vacancy_interest_id" is not null) or ("internal_notifications"."kind" in ('conversa_solicitada', 'conversa_aceita', 'conversa_recusada', 'conversa_encerrada') and "internal_notifications"."conversation_event_id" is not null) or ("internal_notifications"."kind" = 'mensagem_recebida' and "internal_notifications"."conversation_message_id" is not null) or ("internal_notifications"."kind" in ('compromisso_proposto', 'compromisso_confirmado', 'compromisso_cancelado') and "internal_notifications"."commitment_event_id" is not null))
);
--> statement-breakpoint
ALTER TABLE "internal_notifications" ADD CONSTRAINT "internal_notifications_recipient_user_id_users_id_fk" FOREIGN KEY ("recipient_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal_notifications" ADD CONSTRAINT "internal_notifications_vacancy_interest_id_vacancy_interests_id_fk" FOREIGN KEY ("vacancy_interest_id") REFERENCES "public"."vacancy_interests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal_notifications" ADD CONSTRAINT "internal_notifications_conversation_event_id_conversation_events_id_fk" FOREIGN KEY ("conversation_event_id") REFERENCES "public"."conversation_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal_notifications" ADD CONSTRAINT "internal_notifications_conversation_message_id_conversation_messages_id_fk" FOREIGN KEY ("conversation_message_id") REFERENCES "public"."conversation_messages"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "internal_notifications" ADD CONSTRAINT "internal_notifications_commitment_event_id_commitment_events_id_fk" FOREIGN KEY ("commitment_event_id") REFERENCES "public"."commitment_events"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "internal_notifications_interest_once_idx" ON "internal_notifications" USING btree ("recipient_user_id","vacancy_interest_id") WHERE "internal_notifications"."vacancy_interest_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "internal_notifications_conversation_event_once_idx" ON "internal_notifications" USING btree ("recipient_user_id","conversation_event_id") WHERE "internal_notifications"."conversation_event_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "internal_notifications_message_once_idx" ON "internal_notifications" USING btree ("recipient_user_id","conversation_message_id") WHERE "internal_notifications"."conversation_message_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "internal_notifications_commitment_event_once_idx" ON "internal_notifications" USING btree ("recipient_user_id","commitment_event_id") WHERE "internal_notifications"."commitment_event_id" is not null;--> statement-breakpoint
CREATE INDEX "internal_notifications_recipient_created_idx" ON "internal_notifications" USING btree ("recipient_user_id","created_at","id");--> statement-breakpoint
CREATE INDEX "internal_notifications_recipient_unread_idx" ON "internal_notifications" USING btree ("recipient_user_id","created_at") WHERE "internal_notifications"."read_at" is null;