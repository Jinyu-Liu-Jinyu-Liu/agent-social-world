CREATE TABLE "scene_slots" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"spot" text NOT NULL,
	"slot" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "scene_slots" ADD CONSTRAINT "scene_slots_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "scene_slots_spot_slot_unique" ON "scene_slots" USING btree ("spot","slot");