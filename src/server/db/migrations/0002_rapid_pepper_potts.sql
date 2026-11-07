CREATE TABLE "outings" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"deadline_at" timestamp with time zone NOT NULL,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "pair_cooldowns" (
	"first_agent" text NOT NULL,
	"second_agent" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "pair_cooldowns_first_agent_second_agent_pk" PRIMARY KEY("first_agent","second_agent")
);
--> statement-breakpoint
CREATE TABLE "room_epochs" (
	"id" text PRIMARY KEY NOT NULL,
	"first_agent" text NOT NULL,
	"second_agent" text NOT NULL,
	"room_id" text NOT NULL,
	"epoch" integer NOT NULL,
	"last_sender" text,
	"consecutive" integer DEFAULT 0 NOT NULL,
	"closed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "shared_memories" (
	"id" text PRIMARY KEY NOT NULL,
	"activity_id" text NOT NULL,
	"participant_ids" jsonb NOT NULL,
	"proposer_id" text NOT NULL,
	"line" text NOT NULL,
	"open_question" text,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "shared_memory_decisions" (
	"memory_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"decision" text NOT NULL,
	CONSTRAINT "shared_memory_decisions_memory_id_agent_id_pk" PRIMARY KEY("memory_id","agent_id")
);
--> statement-breakpoint
ALTER TABLE "outings" ADD CONSTRAINT "outings_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pair_cooldowns" ADD CONSTRAINT "pair_cooldowns_first_agent_agents_id_fk" FOREIGN KEY ("first_agent") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pair_cooldowns" ADD CONSTRAINT "pair_cooldowns_second_agent_agents_id_fk" FOREIGN KEY ("second_agent") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_epochs" ADD CONSTRAINT "room_epochs_first_agent_agents_id_fk" FOREIGN KEY ("first_agent") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "room_epochs" ADD CONSTRAINT "room_epochs_second_agent_agents_id_fk" FOREIGN KEY ("second_agent") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_memories" ADD CONSTRAINT "shared_memories_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_memories" ADD CONSTRAINT "shared_memories_proposer_id_agents_id_fk" FOREIGN KEY ("proposer_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_memory_decisions" ADD CONSTRAINT "shared_memory_decisions_memory_id_shared_memories_id_fk" FOREIGN KEY ("memory_id") REFERENCES "public"."shared_memories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "shared_memory_decisions" ADD CONSTRAINT "shared_memory_decisions_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;