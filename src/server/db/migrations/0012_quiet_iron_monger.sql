CREATE TABLE "activity_cards" (
	"id" text PRIMARY KEY NOT NULL,
	"activity_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"title" text NOT NULL,
	"markdown" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"seen_at" timestamp with time zone,
	CONSTRAINT "activity_cards_activity_agent_unique" UNIQUE("activity_id","agent_id")
);
--> statement-breakpoint
ALTER TABLE "activity_cards" ADD CONSTRAINT "activity_cards_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_cards" ADD CONSTRAINT "activity_cards_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;