CREATE TABLE "solo_sessions" ("agent_id" text PRIMARY KEY REFERENCES "agents"("id"), "activity" text NOT NULL, "step" integer NOT NULL);
--> statement-breakpoint
CREATE TABLE "solo_draws" ("id" text PRIMARY KEY, "agent_id" text NOT NULL REFERENCES "agents"("id"), "activity" text NOT NULL, "card_id" text NOT NULL, "seed" text NOT NULL, "pool" jsonb NOT NULL, "created_at" timestamp with time zone DEFAULT now() NOT NULL);
--> statement-breakpoint
CREATE INDEX "solo_draws_agent_date" ON "solo_draws" ("agent_id", "created_at");
