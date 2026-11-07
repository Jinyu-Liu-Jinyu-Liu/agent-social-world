CREATE TABLE "home_activity_completions" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"activity" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "home_activity_state" (
	"agent_id" text NOT NULL,
	"room" text NOT NULL,
	"summary" text NOT NULL,
	"completed_at" timestamp with time zone NOT NULL,
	"dream_seed_memory_id" text,
	CONSTRAINT "home_activity_state_agent_id_room_pk" PRIMARY KEY("agent_id","room")
);
--> statement-breakpoint
ALTER TABLE "solo_sessions" ADD COLUMN "selection" text;--> statement-breakpoint
ALTER TABLE "home_activity_completions" ADD CONSTRAINT "home_activity_completions_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_activity_state" ADD CONSTRAINT "home_activity_state_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;