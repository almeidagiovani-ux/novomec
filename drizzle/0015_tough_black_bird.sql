CREATE TABLE "web_push_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"notification_id" uuid NOT NULL,
	"subscription_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"locked_until" timestamp with time zone,
	"delivered_at" timestamp with time zone,
	"failure_code" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "web_push_outbox_status_check" CHECK ("web_push_outbox"."status" in ('pending', 'delivered', 'invalid_subscription', 'expired', 'exhausted')),
	CONSTRAINT "web_push_outbox_attempts_check" CHECK ("web_push_outbox"."attempts" between 0 and 3),
	CONSTRAINT "web_push_outbox_failure_code_check" CHECK ("web_push_outbox"."failure_code" is null or "web_push_outbox"."failure_code" in ('temporary_failure', 'invalid_subscription', 'invalid_encrypted_subscription'))
);
--> statement-breakpoint
CREATE TABLE "web_push_subscriptions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"endpoint_hash" text NOT NULL,
	"encrypted_subscription" text NOT NULL,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "web_push_subscriptions_hash_check" CHECK (char_length("web_push_subscriptions"."endpoint_hash") = 64),
	CONSTRAINT "web_push_subscriptions_ciphertext_check" CHECK (char_length("web_push_subscriptions"."encrypted_subscription") between 64 and 4096)
);
--> statement-breakpoint
ALTER TABLE "web_push_outbox" ADD CONSTRAINT "web_push_outbox_notification_id_internal_notifications_id_fk" FOREIGN KEY ("notification_id") REFERENCES "public"."internal_notifications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "web_push_outbox" ADD CONSTRAINT "web_push_outbox_subscription_id_web_push_subscriptions_id_fk" FOREIGN KEY ("subscription_id") REFERENCES "public"."web_push_subscriptions"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "web_push_subscriptions" ADD CONSTRAINT "web_push_subscriptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "web_push_outbox_notification_subscription_once_idx" ON "web_push_outbox" USING btree ("notification_id","subscription_id");--> statement-breakpoint
CREATE INDEX "web_push_outbox_pending_idx" ON "web_push_outbox" USING btree ("available_at","created_at") WHERE "web_push_outbox"."status" = 'pending';--> statement-breakpoint
CREATE UNIQUE INDEX "web_push_subscriptions_endpoint_hash_idx" ON "web_push_subscriptions" USING btree ("endpoint_hash");--> statement-breakpoint
CREATE INDEX "web_push_subscriptions_user_active_idx" ON "web_push_subscriptions" USING btree ("user_id","created_at") WHERE "web_push_subscriptions"."revoked_at" is null;