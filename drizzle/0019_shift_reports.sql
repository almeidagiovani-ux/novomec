CREATE TABLE "shift_report_contests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"contester_user_id" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'aberta' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	"decided_by_user_id" text,
	"decision_reason" text,
	CONSTRAINT "shift_report_contests_report_unique" UNIQUE("report_id"),
	CONSTRAINT "shift_report_contests_status_check" CHECK ("shift_report_contests"."status" in ('aberta', 'mantido', 'removido')),
	CONSTRAINT "shift_report_contests_reason_length" CHECK (char_length("shift_report_contests"."reason") between 10 and 500),
	CONSTRAINT "shift_report_contests_decision_check" CHECK (("shift_report_contests"."status" = 'aberta' and "shift_report_contests"."decided_at" is null and "shift_report_contests"."decided_by_user_id" is null) or ("shift_report_contests"."status" <> 'aberta' and "shift_report_contests"."decided_at" is not null and "shift_report_contests"."decided_by_user_id" is not null and "shift_report_contests"."decision_reason" is not null))
);
--> statement-breakpoint
CREATE TABLE "shift_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"commitment_id" uuid NOT NULL,
	"author_user_id" text NOT NULL,
	"subject_user_id" text NOT NULL,
	"side" text NOT NULL,
	"attendance" text,
	"punctuality" text,
	"as_agreed" text,
	"payment" text,
	"payment_due_date" date,
	"payment_answered_at" timestamp with time zone,
	"function_as_announced" text,
	"conditions_respected" text,
	"private_comment" text,
	"rater_weight" double precision NOT NULL,
	"formula_version" text NOT NULL,
	"submitted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shift_reports_commitment_author_unique" UNIQUE("commitment_id","author_user_id"),
	CONSTRAINT "shift_reports_side_check" CHECK ("shift_reports"."side" in ('contratante', 'trabalhador')),
	CONSTRAINT "shift_reports_people_check" CHECK ("shift_reports"."author_user_id" <> "shift_reports"."subject_user_id"),
	CONSTRAINT "shift_reports_attendance_check" CHECK ("shift_reports"."attendance" is null or "shift_reports"."attendance" in ('compareceu', 'avisou', 'faltou')),
	CONSTRAINT "shift_reports_punctuality_check" CHECK ("shift_reports"."punctuality" is null or "shift_reports"."punctuality" in ('sim', 'atrasou_pouco', 'atrasou_muito')),
	CONSTRAINT "shift_reports_as_agreed_check" CHECK ("shift_reports"."as_agreed" is null or "shift_reports"."as_agreed" in ('sim', 'em_parte', 'nao')),
	CONSTRAINT "shift_reports_payment_check" CHECK ("shift_reports"."payment" is null or "shift_reports"."payment" in ('sim', 'ainda_nao_venceu', 'nao')),
	CONSTRAINT "shift_reports_yes_no_check" CHECK (("shift_reports"."function_as_announced" is null or "shift_reports"."function_as_announced" in ('sim', 'nao')) and ("shift_reports"."conditions_respected" is null or "shift_reports"."conditions_respected" in ('sim', 'nao'))),
	CONSTRAINT "shift_reports_shape_check" CHECK (("shift_reports"."side" = 'contratante' and "shift_reports"."attendance" is not null and "shift_reports"."payment" is null and "shift_reports"."function_as_announced" is null and "shift_reports"."conditions_respected" is null and (("shift_reports"."attendance" = 'compareceu') = ("shift_reports"."punctuality" is not null and "shift_reports"."as_agreed" is not null))) or ("shift_reports"."side" = 'trabalhador' and "shift_reports"."attendance" is null and "shift_reports"."punctuality" is null and "shift_reports"."as_agreed" is null and "shift_reports"."payment" is not null and "shift_reports"."function_as_announced" is not null and "shift_reports"."conditions_respected" is not null)),
	CONSTRAINT "shift_reports_due_date_check" CHECK ((coalesce("shift_reports"."payment", '') = 'ainda_nao_venceu') = ("shift_reports"."payment_due_date" is not null and "shift_reports"."payment_answered_at" is null) or ("shift_reports"."payment" in ('sim', 'nao') and "shift_reports"."payment_due_date" is not null and "shift_reports"."payment_answered_at" is not null)),
	CONSTRAINT "shift_reports_comment_length" CHECK ("shift_reports"."private_comment" is null or char_length("shift_reports"."private_comment") <= 500),
	CONSTRAINT "shift_reports_weight_check" CHECK ("shift_reports"."rater_weight" in (0.5, 1))
);
--> statement-breakpoint
ALTER TABLE "shift_report_contests" ADD CONSTRAINT "shift_report_contests_report_id_shift_reports_id_fk" FOREIGN KEY ("report_id") REFERENCES "public"."shift_reports"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_report_contests" ADD CONSTRAINT "shift_report_contests_contester_user_id_users_id_fk" FOREIGN KEY ("contester_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_report_contests" ADD CONSTRAINT "shift_report_contests_decided_by_user_id_users_id_fk" FOREIGN KEY ("decided_by_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_reports" ADD CONSTRAINT "shift_reports_commitment_id_commitments_id_fk" FOREIGN KEY ("commitment_id") REFERENCES "public"."commitments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_reports" ADD CONSTRAINT "shift_reports_author_user_id_users_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shift_reports" ADD CONSTRAINT "shift_reports_subject_user_id_users_id_fk" FOREIGN KEY ("subject_user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shift_report_contests_status_idx" ON "shift_report_contests" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "shift_reports_subject_idx" ON "shift_reports" USING btree ("subject_user_id","side","submitted_at");