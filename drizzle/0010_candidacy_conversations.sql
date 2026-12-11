CREATE TABLE "conversation_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"conversation_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversation_events_action_unique" UNIQUE("conversation_id","type"),
	CONSTRAINT "conversation_events_type_check" CHECK ("conversation_events"."type" in ('solicitada', 'aceita', 'recusada', 'encerrada'))
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"interest_id" uuid NOT NULL,
	"hirer_user_id" text NOT NULL,
	"worker_user_id" text NOT NULL,
	"requested_by_user_id" text NOT NULL,
	"status" text DEFAULT 'solicitada' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "conversations_interest_unique" UNIQUE("interest_id"),
	CONSTRAINT "conversations_status_check" CHECK ("conversations"."status" in ('solicitada', 'aceita', 'recusada', 'encerrada')),
	CONSTRAINT "conversations_participants_check" CHECK ("conversations"."hirer_user_id" <> "conversations"."worker_user_id"),
	CONSTRAINT "conversations_requester_check" CHECK ("conversations"."requested_by_user_id" in ("conversations"."hirer_user_id", "conversations"."worker_user_id"))
);
--> statement-breakpoint
ALTER TABLE "conversation_events" ADD CONSTRAINT "conversation_events_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversation_events" ADD CONSTRAINT "conversation_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_interest_id_vacancy_interests_id_fk" FOREIGN KEY ("interest_id") REFERENCES "public"."vacancy_interests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_hirer_user_id_users_id_fk" FOREIGN KEY ("hirer_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_worker_user_id_users_id_fk" FOREIGN KEY ("worker_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conversations" ADD CONSTRAINT "conversations_requested_by_user_id_users_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "conversation_events_response_once_idx" ON "conversation_events" USING btree ("conversation_id") WHERE "conversation_events"."type" in ('aceita', 'recusada');--> statement-breakpoint
CREATE INDEX "conversation_events_timeline_idx" ON "conversation_events" USING btree ("conversation_id","created_at");--> statement-breakpoint
CREATE INDEX "conversations_hirer_status_updated_idx" ON "conversations" USING btree ("hirer_user_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "conversations_worker_status_updated_idx" ON "conversations" USING btree ("worker_user_id","status","updated_at");