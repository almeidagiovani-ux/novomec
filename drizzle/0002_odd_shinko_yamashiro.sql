CREATE TABLE "availability_exceptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	"kind" text NOT NULL,
	"starts_at" time,
	"ends_at" time,
	CONSTRAINT "availability_exceptions_user_date_unique" UNIQUE("user_id","date"),
	CONSTRAINT "availability_exceptions_kind_check" CHECK ("availability_exceptions"."kind" in ('disponivel', 'indisponivel')),
	CONSTRAINT "availability_exceptions_interval_check" CHECK ("availability_exceptions"."starts_at" is null or ("availability_exceptions"."ends_at" is not null and "availability_exceptions"."starts_at" < "availability_exceptions"."ends_at"))
);
--> statement-breakpoint
CREATE TABLE "availability_windows" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"weekday" integer NOT NULL,
	"starts_at" time NOT NULL,
	"ends_at" time NOT NULL,
	CONSTRAINT "availability_windows_unique" UNIQUE("user_id","weekday","starts_at","ends_at"),
	CONSTRAINT "availability_windows_weekday_check" CHECK ("availability_windows"."weekday" between 0 and 6),
	CONSTRAINT "availability_windows_interval_check" CHECK ("availability_windows"."starts_at" < "availability_windows"."ends_at")
);
--> statement-breakpoint
CREATE TABLE "establishments" (
	"user_id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"city" text DEFAULT 'Limeira' NOT NULL,
	"neighborhood" text,
	CONSTRAINT "establishments_name_length" CHECK (char_length("establishments"."name") between 1 and 100),
	CONSTRAINT "establishments_city_length" CHECK (char_length("establishments"."city") between 1 and 80),
	CONSTRAINT "establishments_neighborhood_length" CHECK ("establishments"."neighborhood" is null or char_length("establishments"."neighborhood") <= 80)
);
--> statement-breakpoint
CREATE TABLE "function_catalog" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "function_catalog_name_unique" UNIQUE("name"),
	CONSTRAINT "function_catalog_slug_format" CHECK ("function_catalog"."slug" ~ '^[a-z0-9]+(-[a-z0-9]+)*$')
);
--> statement-breakpoint
CREATE TABLE "profiles" (
	"user_id" text PRIMARY KEY NOT NULL,
	"display_name" text,
	"city" text DEFAULT 'Limeira' NOT NULL,
	"neighborhood" text,
	"bio" text,
	"photo_key" text,
	CONSTRAINT "profiles_display_name_length" CHECK (char_length("profiles"."display_name") <= 80),
	CONSTRAINT "profiles_city_length" CHECK (char_length("profiles"."city") between 1 and 80),
	CONSTRAINT "profiles_neighborhood_length" CHECK ("profiles"."neighborhood" is null or char_length("profiles"."neighborhood") <= 80),
	CONSTRAINT "profiles_bio_length" CHECK ("profiles"."bio" is null or char_length("profiles"."bio") <= 160)
);
--> statement-breakpoint
CREATE TABLE "worker_functions" (
	"user_id" text NOT NULL,
	"function_slug" text NOT NULL,
	"level" text DEFAULT 'iniciante' NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "worker_functions_user_id_function_slug_pk" PRIMARY KEY("user_id","function_slug"),
	CONSTRAINT "worker_functions_level_check" CHECK ("worker_functions"."level" in ('iniciante', 'intermediario', 'experiente'))
);
--> statement-breakpoint
ALTER TABLE "availability_exceptions" ADD CONSTRAINT "availability_exceptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "availability_windows" ADD CONSTRAINT "availability_windows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "establishments" ADD CONSTRAINT "establishments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_functions" ADD CONSTRAINT "worker_functions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_functions" ADD CONSTRAINT "worker_functions_function_slug_function_catalog_slug_fk" FOREIGN KEY ("function_slug") REFERENCES "public"."function_catalog"("slug") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "availability_exceptions_date_idx" ON "availability_exceptions" USING btree ("date");--> statement-breakpoint
CREATE INDEX "availability_windows_user_day_idx" ON "availability_windows" USING btree ("user_id","weekday");--> statement-breakpoint
CREATE INDEX "function_catalog_active_order_idx" ON "function_catalog" USING btree ("active","sort_order");--> statement-breakpoint
CREATE INDEX "worker_functions_slug_active_idx" ON "worker_functions" USING btree ("function_slug","active");