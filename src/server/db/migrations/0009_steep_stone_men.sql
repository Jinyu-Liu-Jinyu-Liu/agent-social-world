CREATE TABLE "activity_ratings" (
	"activity_id" text NOT NULL,
	"rater" text NOT NULL,
	"ratee" text NOT NULL,
	"rating" text NOT NULL,
	"event_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activity_ratings_activity_id_rater_pk" PRIMARY KEY("activity_id","rater")
);
--> statement-breakpoint
ALTER TABLE "activity_ratings" ADD CONSTRAINT "activity_ratings_activity_id_activities_id_fk" FOREIGN KEY ("activity_id") REFERENCES "public"."activities"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_ratings" ADD CONSTRAINT "activity_ratings_rater_agents_id_fk" FOREIGN KEY ("rater") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_ratings" ADD CONSTRAINT "activity_ratings_ratee_agents_id_fk" FOREIGN KEY ("ratee") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;