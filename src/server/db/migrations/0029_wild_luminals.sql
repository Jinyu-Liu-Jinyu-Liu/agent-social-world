ALTER TABLE "scene_slots" ADD COLUMN "world_cell" integer;
--> statement-breakpoint
WITH numbered AS (
  SELECT "agent_id", (row_number() OVER (ORDER BY "spot", "slot", "agent_id") - 1)::integer AS cell
  FROM "scene_slots"
)
UPDATE "scene_slots" SET "world_cell" = numbered.cell FROM numbered WHERE "scene_slots"."agent_id" = numbered."agent_id";
--> statement-breakpoint
ALTER TABLE "scene_slots" ALTER COLUMN "world_cell" SET NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX "scene_slots_world_cell_unique" ON "scene_slots" USING btree ("world_cell");
