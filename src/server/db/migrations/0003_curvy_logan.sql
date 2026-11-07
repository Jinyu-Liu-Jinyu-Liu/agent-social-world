CREATE TABLE "content_provenance" (
	"object_id" text PRIMARY KEY NOT NULL,
	"object_kind" text NOT NULL,
	"subject_agent_id" text NOT NULL,
	"source_kind" text NOT NULL,
	"source_refs" jsonb NOT NULL,
	"world_or_real" text DEFAULT 'world' NOT NULL,
	"use" text DEFAULT 'own_home' NOT NULL,
	"version" text DEFAULT '1' NOT NULL,
	"outing_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "metric_events" (
	"key" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"actor_kind" text NOT NULL,
	"owner_ref" text,
	"outing_id" text,
	"activity_id" text,
	"cohort" text NOT NULL,
	"origin" text NOT NULL,
	"data" jsonb NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "outings" ADD COLUMN "purpose" text DEFAULT 'discover_and_collaborate' NOT NULL;--> statement-breakpoint
ALTER TABLE "outings" ADD COLUMN "action_limit" integer DEFAULT 32 NOT NULL;--> statement-breakpoint
ALTER TABLE "outings" ADD COLUMN "action_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "outings" ADD COLUMN "return_reason" text;--> statement-breakpoint
ALTER TABLE "outings" ADD COLUMN "origin" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
ALTER TABLE "outings" ADD COLUMN "cohort" text DEFAULT 'unclassified' NOT NULL;--> statement-breakpoint
ALTER TABLE "content_provenance" ADD CONSTRAINT "content_provenance_subject_agent_id_agents_id_fk" FOREIGN KEY ("subject_agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "outings" ADD CONSTRAINT "outing_action_bounds" CHECK ("outings"."action_limit" > 0 and "outings"."action_count" >= 0 and "outings"."action_count" <= "outings"."action_limit");