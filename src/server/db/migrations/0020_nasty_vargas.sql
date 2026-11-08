ALTER TABLE "agents" ADD COLUMN "pet_look" integer;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "resting" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agent_pet_look_bounds" CHECK ("agents"."pet_look" is null or "agents"."pet_look" between 0 and 8);