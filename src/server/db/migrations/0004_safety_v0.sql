ALTER TABLE "relay_checks" ADD COLUMN "reason_code" text;--> statement-breakpoint
ALTER TABLE "blocks" ADD COLUMN "scope" text DEFAULT 'agent' NOT NULL;