CREATE TABLE "friendship_stars" (
	"first_agent" text NOT NULL,
	"second_agent" text NOT NULL,
	"event_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friendship_stars_first_agent_second_agent_event_id_pk" PRIMARY KEY("first_agent","second_agent","event_id")
);
--> statement-breakpoint
CREATE TABLE "introduction_proposals" (
	"id" text PRIMARY KEY NOT NULL,
	"data" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "friendship_stars" ADD CONSTRAINT "friendship_stars_first_agent_agents_id_fk" FOREIGN KEY ("first_agent") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendship_stars" ADD CONSTRAINT "friendship_stars_second_agent_agents_id_fk" FOREIGN KEY ("second_agent") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;