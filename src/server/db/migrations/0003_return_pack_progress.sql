CREATE TABLE "return_pack_progress" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"last_at" timestamp with time zone NOT NULL,
	"last_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "return_pack_progress" ADD CONSTRAINT "return_pack_progress_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;