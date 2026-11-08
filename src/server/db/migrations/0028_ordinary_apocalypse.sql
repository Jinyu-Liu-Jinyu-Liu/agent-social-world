CREATE TABLE "home_calls" (
	"room_id" text PRIMARY KEY NOT NULL,
	"owner_id" text NOT NULL,
	"group_room_id" text,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "home_calls" ADD CONSTRAINT "home_calls_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_calls" ADD CONSTRAINT "home_calls_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "home_calls" ADD CONSTRAINT "home_calls_group_room_id_rooms_id_fk" FOREIGN KEY ("group_room_id") REFERENCES "public"."rooms"("id") ON DELETE no action ON UPDATE no action;