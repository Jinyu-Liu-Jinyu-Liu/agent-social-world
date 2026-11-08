CREATE TABLE "choreography_events" (
	"viewer_id" text NOT NULL,
	"cursor" bigint NOT NULL,
	"room" text NOT NULL,
	"seq" bigint NOT NULL,
	"actor_id" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"cue" jsonb NOT NULL,
	CONSTRAINT "choreography_events_viewer_id_cursor_pk" PRIMARY KEY("viewer_id","cursor"),
	CONSTRAINT "choreography_events_viewer_id_room_seq_unique" UNIQUE("viewer_id","room","seq")
);
--> statement-breakpoint
ALTER TABLE "choreography_events" ADD CONSTRAINT "choreography_events_viewer_id_humans_id_fk" FOREIGN KEY ("viewer_id") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "choreography_events" ADD CONSTRAINT "choreography_events_actor_id_agents_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "choreography_events_at_idx" ON "choreography_events" USING btree ("at");