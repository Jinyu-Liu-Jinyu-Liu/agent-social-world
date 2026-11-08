CREATE TABLE "world_movement_results" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"outcome" text NOT NULL,
	"message" text NOT NULL,
	"happened_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "world_movements" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"ends_at" timestamp with time zone NOT NULL,
	"destination" jsonb NOT NULL,
	"path" jsonb NOT NULL,
	"table_id" text,
	"join_requested" boolean DEFAULT false NOT NULL,
	CONSTRAINT "world_movements_interval" CHECK ("world_movements"."ends_at" > "world_movements"."started_at")
);
--> statement-breakpoint
ALTER TABLE "world_movement_results" ADD CONSTRAINT "world_movement_results_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_movements" ADD CONSTRAINT "world_movements_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "world_movements" ADD CONSTRAINT "world_movements_table_id_activities_id_fk" FOREIGN KEY ("table_id") REFERENCES "public"."activities"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "world_movements_due_idx" ON "world_movements" USING btree ("ends_at");
--> statement-breakpoint
-- Notifications are post-commit hints; live_versions remains authoritative.
CREATE OR REPLACE FUNCTION asw_live_bump(k text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO live_versions (key, version) VALUES (k, '1')
  ON CONFLICT (key) DO UPDATE SET version = (live_versions.version::bigint + 1)::text;
  PERFORM pg_notify('asw_live', k);
END $$;
--> statement-breakpoint
DROP TRIGGER live_activity_players ON activity_players;
--> statement-breakpoint
CREATE TRIGGER live_activity_players AFTER INSERT OR UPDATE OR DELETE ON activity_players FOR EACH ROW EXECUTE FUNCTION asw_live_change('activity', 'agent_id', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_activity_plaza AFTER INSERT OR UPDATE OR DELETE ON activities FOR EACH ROW EXECUTE FUNCTION asw_live_change('', '', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_world_movements AFTER INSERT OR UPDATE OR DELETE ON world_movements FOR EACH ROW EXECUTE FUNCTION asw_live_change('agent', 'agent_id', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_world_movement_results AFTER INSERT OR UPDATE OR DELETE ON world_movement_results FOR EACH ROW EXECUTE FUNCTION asw_live_change('agent', 'agent_id', '');
