CREATE TABLE "commitment_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"commitment_id" uuid NOT NULL,
	"actor_user_id" text NOT NULL,
	"type" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commitment_events_action_unique" UNIQUE("commitment_id","type"),
	CONSTRAINT "commitment_events_type_check" CHECK ("commitment_events"."type" in ('selecionado_pelo_contratante', 'aceito_pelo_profissional'))
);
--> statement-breakpoint
CREATE TABLE "commitments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vacancy_id" uuid NOT NULL,
	"interest_id" uuid NOT NULL,
	"hirer_user_id" text NOT NULL,
	"worker_user_id" text NOT NULL,
	"status" text DEFAULT 'aguardando_aceite' NOT NULL,
	"terms_version" integer DEFAULT 1 NOT NULL,
	"establishment_name" text NOT NULL,
	"worker_display_name" text NOT NULL,
	"type" text NOT NULL,
	"function_slug" text NOT NULL,
	"function_name" text NOT NULL,
	"work_date" date NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"ends_next_day" boolean DEFAULT false NOT NULL,
	"workplace_label" text NOT NULL,
	"amount_cents" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"confirmed_at" timestamp with time zone,
	CONSTRAINT "commitments_vacancy_unique" UNIQUE("vacancy_id"),
	CONSTRAINT "commitments_interest_unique" UNIQUE("interest_id"),
	CONSTRAINT "commitments_status_check" CHECK ("commitments"."status" in ('aguardando_aceite', 'confirmado')),
	CONSTRAINT "commitments_participants_check" CHECK ("commitments"."hirer_user_id" <> "commitments"."worker_user_id"),
	CONSTRAINT "commitments_terms_version_check" CHECK ("commitments"."terms_version" > 0),
	CONSTRAINT "commitments_amount_check" CHECK ("commitments"."amount_cents" between 1 and 100000000),
	CONSTRAINT "commitments_interval_check" CHECK (("commitments"."ends_next_day" and "commitments"."starts_at" > "commitments"."ends_at") or (not "commitments"."ends_next_day" and "commitments"."starts_at" < "commitments"."ends_at")),
	CONSTRAINT "commitments_confirmation_check" CHECK (("commitments"."status" = 'aguardando_aceite' and "commitments"."confirmed_at" is null) or ("commitments"."status" = 'confirmado' and "commitments"."confirmed_at" is not null))
);
--> statement-breakpoint
ALTER TABLE "vacancies" DROP CONSTRAINT "vacancies_status_check";--> statement-breakpoint
ALTER TABLE "vacancy_interests" DROP CONSTRAINT "vacancy_interests_status_check";--> statement-breakpoint
ALTER TABLE "commitment_events" ADD CONSTRAINT "commitment_events_commitment_id_commitments_id_fk" FOREIGN KEY ("commitment_id") REFERENCES "public"."commitments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitment_events" ADD CONSTRAINT "commitment_events_actor_user_id_users_id_fk" FOREIGN KEY ("actor_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_interest_id_vacancy_interests_id_fk" FOREIGN KEY ("interest_id") REFERENCES "public"."vacancy_interests"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_hirer_user_id_users_id_fk" FOREIGN KEY ("hirer_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_worker_user_id_users_id_fk" FOREIGN KEY ("worker_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "commitment_events_timeline_idx" ON "commitment_events" USING btree ("commitment_id","created_at");--> statement-breakpoint
CREATE INDEX "commitments_hirer_status_work_idx" ON "commitments" USING btree ("hirer_user_id","status","work_date","starts_at");--> statement-breakpoint
CREATE INDEX "commitments_worker_status_work_idx" ON "commitments" USING btree ("worker_user_id","status","work_date","starts_at");--> statement-breakpoint
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_status_check" CHECK ("vacancies"."status" in ('aberta', 'cancelada', 'fechada_com_alguem'));--> statement-breakpoint
ALTER TABLE "vacancy_interests" ADD CONSTRAINT "vacancy_interests_status_check" CHECK ("vacancy_interests"."status" in ('ativo', 'retirado', 'selecionado'));