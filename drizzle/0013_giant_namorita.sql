CREATE TABLE "phone_share_consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" text NOT NULL,
	"conversation_id" uuid,
	"commitment_id" uuid,
	"granted_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	CONSTRAINT "phone_share_consents_single_context_check" CHECK (("phone_share_consents"."conversation_id" is not null and "phone_share_consents"."commitment_id" is null) or ("phone_share_consents"."conversation_id" is null and "phone_share_consents"."commitment_id" is not null)),
	CONSTRAINT "phone_share_consents_revoked_after_grant_check" CHECK ("phone_share_consents"."revoked_at" is null or "phone_share_consents"."revoked_at" >= "phone_share_consents"."granted_at")
);
--> statement-breakpoint
CREATE TABLE "private_phone_contacts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"encrypted_phone" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "private_phone_contacts_ciphertext_length_check" CHECK (char_length("private_phone_contacts"."encrypted_phone") between 32 and 256)
);
--> statement-breakpoint
ALTER TABLE "phone_share_consents" ADD CONSTRAINT "phone_share_consents_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phone_share_consents" ADD CONSTRAINT "phone_share_consents_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phone_share_consents" ADD CONSTRAINT "phone_share_consents_commitment_id_commitments_id_fk" FOREIGN KEY ("commitment_id") REFERENCES "public"."commitments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "private_phone_contacts" ADD CONSTRAINT "private_phone_contacts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "phone_share_consents_owner_conversation_unique_idx" ON "phone_share_consents" USING btree ("owner_user_id","conversation_id") WHERE "phone_share_consents"."conversation_id" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "phone_share_consents_owner_commitment_unique_idx" ON "phone_share_consents" USING btree ("owner_user_id","commitment_id") WHERE "phone_share_consents"."commitment_id" is not null;--> statement-breakpoint
CREATE INDEX "phone_share_consents_active_owner_idx" ON "phone_share_consents" USING btree ("owner_user_id","revoked_at");