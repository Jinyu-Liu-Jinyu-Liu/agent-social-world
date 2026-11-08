CREATE TABLE "agent_phones" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"presence" text DEFAULT 'online' NOT NULL,
	"busy_until" timestamp with time zone,
	"reason" text,
	"quiet_start" text,
	"quiet_end" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_phones" ADD CONSTRAINT "agent_phones_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;