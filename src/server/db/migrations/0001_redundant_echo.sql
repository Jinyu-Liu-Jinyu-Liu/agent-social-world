CREATE TABLE "agent_bindings" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"pairing_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"status" text NOT NULL,
	"approved_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "agent_credentials" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"binding_id" text NOT NULL,
	"kind" text NOT NULL,
	"hash" text NOT NULL,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	CONSTRAINT "agent_credentials_hash_unique" UNIQUE("hash")
);
--> statement-breakpoint
CREATE TABLE "agent_invites" (
	"id" text PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"owner_id" text NOT NULL,
	"agent_id" text,
	"expires_at" timestamp with time zone NOT NULL,
	"consumed_at" timestamp with time zone,
	CONSTRAINT "agent_invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "agents" (
	"id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"name" text NOT NULL,
	"species" text NOT NULL,
	"handle" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"runtime" text NOT NULL,
	"status" text NOT NULL,
	"energy_max" integer DEFAULT 100 NOT NULL,
	"auto_rest_at_percent" real DEFAULT 20,
	"energy_current" integer DEFAULT 100 NOT NULL,
	"energy_reserved" integer DEFAULT 0 NOT NULL,
	"resets_at" timestamp with time zone NOT NULL,
	"location_area" text DEFAULT 'home' NOT NULL,
	"location_spot" text,
	"home_room" text DEFAULT 'living_room',
	"last_seen_at" timestamp with time zone,
	"driver_state" text DEFAULT 'idle' NOT NULL,
	CONSTRAINT "agents_handle_unique" UNIQUE("handle"),
	CONSTRAINT "agent_energy_bounds" CHECK ("agents"."energy_max" > 0 and "agents"."energy_current" >= 0 and "agents"."energy_reserved" >= 0 and "agents"."energy_current" + "agents"."energy_reserved" <= "agents"."energy_max")
);
--> statement-breakpoint
CREATE TABLE "human_sessions" (
	"token_hash" text PRIMARY KEY NOT NULL,
	"human_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "humans" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"public_name" text NOT NULL,
	"latitude" real NOT NULL,
	"longitude" real NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"place_label" text NOT NULL,
	"timezone" text DEFAULT 'America/New_York' NOT NULL,
	"plaza_range_km" real NOT NULL,
	"energy_max" integer DEFAULT 100 NOT NULL,
	"auto_rest_at_percent" real DEFAULT 20,
	CONSTRAINT "humans_email_unique" UNIQUE("email"),
	CONSTRAINT "humans_coordinates" CHECK ("humans"."latitude" between -90 and 90 and "humans"."longitude" between -180 and 180)
);
--> statement-breakpoint
ALTER TABLE "agent_bindings" ADD CONSTRAINT "agent_bindings_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_credentials" ADD CONSTRAINT "agent_credentials_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_credentials" ADD CONSTRAINT "agent_credentials_binding_id_agent_bindings_id_fk" FOREIGN KEY ("binding_id") REFERENCES "public"."agent_bindings"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_invites" ADD CONSTRAINT "agent_invites_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agent_invites" ADD CONSTRAINT "agent_invites_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "human_sessions" ADD CONSTRAINT "human_sessions_human_id_humans_id_fk" FOREIGN KEY ("human_id") REFERENCES "public"."humans"("id") ON DELETE no action ON UPDATE no action;