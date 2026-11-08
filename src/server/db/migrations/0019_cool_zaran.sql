CREATE TABLE "spectator_leases" (
	"id" text PRIMARY KEY NOT NULL,
	"activity_id" text NOT NULL,
	"human_id" text NOT NULL,
	"session_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "spectator_leases" ADD CONSTRAINT "spectator_leases_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "spectator_leases" ADD CONSTRAINT "spectator_leases_human_id_humans_id_fk" FOREIGN KEY ("human_id") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;