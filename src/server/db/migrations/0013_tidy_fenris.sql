CREATE TABLE "wake_attempts" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"subscription_id" text NOT NULL,
	"event_id" text NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"outcome" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "wake_events" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"event_type" text NOT NULL,
	"source_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"due_at" timestamp with time zone DEFAULT now() NOT NULL,
	"delivered_at" timestamp with time zone,
	"claim_until" timestamp with time zone,
	"claim_id" text,
	CONSTRAINT "wake_events_agent_id_event_type_source_id_unique" UNIQUE("agent_id","event_type","source_id")
);
--> statement-breakpoint
CREATE TABLE "wake_subscriptions" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"id" text NOT NULL,
	"url" text NOT NULL,
	"request_key" text NOT NULL,
	"last_attempt_at" timestamp with time zone,
	"failures" integer DEFAULT 0 NOT NULL,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wake_subscriptions_id_unique" UNIQUE("id")
);
--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "wake_allowed" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "wake_attempts" ADD CONSTRAINT "wake_attempts_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wake_events" ADD CONSTRAINT "wake_events_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "wake_subscriptions" ADD CONSTRAINT "wake_subscriptions_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;