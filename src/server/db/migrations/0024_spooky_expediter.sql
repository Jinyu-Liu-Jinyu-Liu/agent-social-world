CREATE TABLE "creation_likes" (
	"owner_id" text NOT NULL,
	"collectible_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "creation_likes_owner_id_collectible_id_pk" PRIMARY KEY("owner_id","collectible_id")
);
--> statement-breakpoint
CREATE TABLE "daily_cycles" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"resets_at" timestamp with time zone NOT NULL,
	"timezone" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "daily_rewards" (
	"agent_id" text NOT NULL,
	"cycle_start" timestamp with time zone NOT NULL,
	"goal" text NOT NULL,
	"reward_kind" text NOT NULL,
	"earned_at" timestamp with time zone NOT NULL,
	CONSTRAINT "daily_rewards_agent_id_cycle_start_goal_pk" PRIMARY KEY("agent_id","cycle_start","goal")
);
--> statement-breakpoint
CREATE TABLE "place_visits" (
	"agent_id" text NOT NULL,
	"place_id" text NOT NULL,
	"first_visited_at" timestamp with time zone NOT NULL,
	CONSTRAINT "place_visits_agent_id_place_id_pk" PRIMARY KEY("agent_id","place_id")
);
--> statement-breakpoint
CREATE TABLE "ranking_consent" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "creation_likes" ADD CONSTRAINT "creation_likes_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_cycles" ADD CONSTRAINT "daily_cycles_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "daily_rewards" ADD CONSTRAINT "daily_rewards_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "place_visits" ADD CONSTRAINT "place_visits_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking_consent" ADD CONSTRAINT "ranking_consent_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;