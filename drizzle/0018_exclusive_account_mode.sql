-- Drizzle runs the migration in a transaction. Hold the lock across the
-- preflight and constraint so a concurrent write cannot pass between them.
LOCK TABLE "users" IN ACCESS EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "users" WHERE "worker" AND "hirer") THEN
    RAISE EXCEPTION 'Account mode migration blocked: accounts with both modes require an approved resolution.';
  END IF;
END $$;
--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_at_most_one_mode" CHECK (not ("users"."worker" and "users"."hirer"));
