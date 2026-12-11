CREATE TABLE "vacancies" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" text NOT NULL,
	"type" text NOT NULL,
	"status" text DEFAULT 'aberta' NOT NULL,
	"title" text NOT NULL,
	"function_slug" text NOT NULL,
	"description" text NOT NULL,
	"establishment_name" text NOT NULL,
	"city" text NOT NULL,
	"neighborhood" text NOT NULL,
	"workplace_address" text,
	"latitude" double precision,
	"longitude" double precision,
	"work_date" date NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	"ends_next_day" boolean DEFAULT false NOT NULL,
	"amount_cents" integer NOT NULL,
	"closes_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vacancies_type_check" CHECK ("vacancies"."type" in ('diaria', 'fixa')),
	CONSTRAINT "vacancies_status_check" CHECK ("vacancies"."status" in ('aberta', 'encerrada')),
	CONSTRAINT "vacancies_title_length" CHECK (char_length("vacancies"."title") between 4 and 100),
	CONSTRAINT "vacancies_description_length" CHECK (char_length("vacancies"."description") between 20 and 1500),
	CONSTRAINT "vacancies_city_length" CHECK (char_length("vacancies"."city") between 1 and 80),
	CONSTRAINT "vacancies_neighborhood_length" CHECK (char_length("vacancies"."neighborhood") between 1 and 80),
	CONSTRAINT "vacancies_amount_check" CHECK ("vacancies"."amount_cents" between 1 and 100000000),
	CONSTRAINT "vacancies_work_interval_check" CHECK (("vacancies"."ends_next_day" and "vacancies"."starts_at" > "vacancies"."ends_at") or (not "vacancies"."ends_next_day" and "vacancies"."starts_at" < "vacancies"."ends_at")),
	CONSTRAINT "vacancies_latitude_check" CHECK ("vacancies"."latitude" is null or "vacancies"."latitude" between -90 and 90),
	CONSTRAINT "vacancies_longitude_check" CHECK ("vacancies"."longitude" is null or "vacancies"."longitude" between -180 and 180),
	CONSTRAINT "vacancies_public_address_coordinates_check" CHECK (("vacancies"."workplace_address" is null and "vacancies"."latitude" is null and "vacancies"."longitude" is null) or ("vacancies"."workplace_address" is not null and (("vacancies"."latitude" is null and "vacancies"."longitude" is null) or ("vacancies"."latitude" is not null and "vacancies"."longitude" is not null))))
);
--> statement-breakpoint
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_function_slug_function_catalog_slug_fk" FOREIGN KEY ("function_slug") REFERENCES "public"."function_catalog"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "vacancies_open_expiry_idx" ON "vacancies" USING btree ("status","closes_at");--> statement-breakpoint
CREATE INDEX "vacancies_function_open_expiry_idx" ON "vacancies" USING btree ("function_slug","status","closes_at");--> statement-breakpoint
CREATE INDEX "vacancies_city_neighborhood_idx" ON "vacancies" USING btree ("city","neighborhood","status");--> statement-breakpoint
CREATE INDEX "vacancies_owner_status_created_idx" ON "vacancies" USING btree ("owner_user_id","status","created_at");