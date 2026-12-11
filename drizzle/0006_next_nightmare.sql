CREATE TABLE "vacancy_interests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"vacancy_id" uuid NOT NULL,
	"worker_user_id" text NOT NULL,
	"status" text DEFAULT 'ativo' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vacancy_interests_vacancy_worker_unique" UNIQUE("vacancy_id","worker_user_id"),
	CONSTRAINT "vacancy_interests_status_check" CHECK ("vacancy_interests"."status" in ('ativo', 'retirado'))
);
--> statement-breakpoint
ALTER TABLE "vacancies" DROP CONSTRAINT "vacancies_status_check";--> statement-breakpoint
ALTER TABLE "vacancies" ADD COLUMN "capacity" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "vacancy_interests" ADD CONSTRAINT "vacancy_interests_vacancy_id_vacancies_id_fk" FOREIGN KEY ("vacancy_id") REFERENCES "public"."vacancies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vacancy_interests" ADD CONSTRAINT "vacancy_interests_worker_user_id_users_id_fk" FOREIGN KEY ("worker_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vacancy_interests_worker_status_updated_idx" ON "vacancy_interests" USING btree ("worker_user_id","status","updated_at");--> statement-breakpoint
CREATE INDEX "vacancy_interests_vacancy_status_created_idx" ON "vacancy_interests" USING btree ("vacancy_id","status","created_at");--> statement-breakpoint
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_capacity_check" CHECK ("vacancies"."capacity" between 1 and 100);--> statement-breakpoint
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_status_check" CHECK ("vacancies"."status" in ('aberta', 'cancelada'));