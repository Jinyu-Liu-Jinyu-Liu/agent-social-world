CREATE TABLE "appearance_events" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"area" text NOT NULL,
	"spot" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "appearance_prompt_pending" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "appearance_events" ADD CONSTRAINT "appearance_events_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appearance_events_agent_created_idx" ON "appearance_events" USING btree ("agent_id","created_at");