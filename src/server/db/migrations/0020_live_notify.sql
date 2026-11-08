-- Notifications are hints delivered only after commit; live_versions remains authoritative.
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
CREATE TABLE world_movements (
  agent_id text PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
  started_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  destination jsonb NOT NULL,
  path jsonb NOT NULL,
  table_id text REFERENCES activities(id) ON DELETE SET NULL,
  join_requested boolean NOT NULL DEFAULT false,
  CHECK (ends_at > started_at)
);
--> statement-breakpoint
CREATE INDEX world_movements_due_idx ON world_movements (ends_at);
--> statement-breakpoint
CREATE TRIGGER live_world_movements AFTER INSERT OR UPDATE OR DELETE ON world_movements FOR EACH ROW EXECUTE FUNCTION asw_live_change('agent', 'agent_id', 'plaza');
--> statement-breakpoint
CREATE TABLE world_movement_results (
  agent_id text PRIMARY KEY REFERENCES agents(id) ON DELETE CASCADE,
  outcome text NOT NULL,
  message text NOT NULL,
  happened_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TRIGGER live_world_movement_results AFTER INSERT OR UPDATE OR DELETE ON world_movement_results FOR EACH ROW EXECUTE FUNCTION asw_live_change('agent', 'agent_id', '');
