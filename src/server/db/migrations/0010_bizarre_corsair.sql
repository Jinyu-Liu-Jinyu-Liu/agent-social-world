CREATE TABLE "solo_draws" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"activity" text NOT NULL,
	"card_id" text NOT NULL,
	"seed" text NOT NULL,
	"pool" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "solo_sessions" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"activity" text NOT NULL,
	"step" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "solo_draws" ADD CONSTRAINT "solo_draws_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "solo_sessions" ADD CONSTRAINT "solo_sessions_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "solo_draws_agent_date" ON "solo_draws" USING btree ("agent_id","created_at");