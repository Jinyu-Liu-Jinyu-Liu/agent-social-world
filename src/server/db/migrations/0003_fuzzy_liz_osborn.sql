CREATE TABLE "pending_activity_moves" (
	"pending_id" text PRIMARY KEY NOT NULL,
	"activity_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"move_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "pending_activity_moves" ADD CONSTRAINT "pending_activity_moves_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pending_activity_moves" ADD CONSTRAINT "pending_activity_moves_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;