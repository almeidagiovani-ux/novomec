CREATE TABLE "vacancy_action_limits" (
	"user_id" text NOT NULL,
	"action" text NOT NULL,
	"window_ends_at" timestamp with time zone NOT NULL,
	"used" integer NOT NULL,
	CONSTRAINT "vacancy_action_limits_user_id_action_pk" PRIMARY KEY("user_id","action"),
	CONSTRAINT "vacancy_action_limits_action_check" CHECK ("vacancy_action_limits"."action" in ('publish_vacancy', 'express_interest')),
	CONSTRAINT "vacancy_action_limits_used_check" CHECK ("vacancy_action_limits"."used" > 0)
);
--> statement-breakpoint
ALTER TABLE "vacancy_action_limits" ADD CONSTRAINT "vacancy_action_limits_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;