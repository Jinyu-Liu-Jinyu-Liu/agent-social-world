CREATE TABLE "live_versions" (
	"key" text PRIMARY KEY NOT NULL,
	"version" text NOT NULL
);
--> statement-breakpoint
CREATE FUNCTION asw_live_bump(k text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO live_versions (key, version) VALUES (k, '1')
  ON CONFLICT (key) DO UPDATE SET version = (live_versions.version::bigint + 1)::text;
END $$;
--> statement-breakpoint
CREATE FUNCTION asw_live_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE r jsonb; owner_id text; kind text;
BEGIN
  r := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  kind := TG_ARGV[0];
  IF TG_ARGV[1] = 'owner_id' THEN owner_id := r->>'owner_id';
  ELSIF TG_ARGV[1] = 'human_id' THEN owner_id := r->>'human_id';
  ELSIF TG_ARGV[1] = 'id' THEN owner_id := r->>'id';
  ELSIF TG_ARGV[1] = 'agent_id' THEN SELECT a.owner_id INTO owner_id FROM agents a WHERE a.id = r->>'agent_id';
  END IF;
  IF owner_id IS NOT NULL THEN PERFORM asw_live_bump('home:' || owner_id || ':' || kind); END IF;
  IF TG_ARGV[2] = 'plaza' THEN PERFORM asw_live_bump('plaza'); END IF;
  RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
END $$;
--> statement-breakpoint
CREATE TRIGGER live_agents AFTER INSERT OR UPDATE OR DELETE ON agents FOR EACH ROW EXECUTE FUNCTION asw_live_change('agent', 'owner_id', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_humans AFTER UPDATE ON humans FOR EACH ROW EXECUTE FUNCTION asw_live_change('agent', 'id', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_letters AFTER INSERT OR UPDATE OR DELETE ON letters FOR EACH ROW EXECUTE FUNCTION asw_live_change('letter', 'agent_id', '');
--> statement-breakpoint
CREATE TRIGGER live_collectibles AFTER INSERT OR UPDATE OR DELETE ON collectible_holders FOR EACH ROW EXECUTE FUNCTION asw_live_change('collectible', 'agent_id', '');
--> statement-breakpoint
CREATE TRIGGER live_cards AFTER INSERT OR UPDATE OR DELETE ON public_cards FOR EACH ROW EXECUTE FUNCTION asw_live_change('card', 'agent_id', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_approvals AFTER INSERT OR UPDATE OR DELETE ON approvals FOR EACH ROW EXECUTE FUNCTION asw_live_change('approval', 'human_id', '');
--> statement-breakpoint
CREATE TRIGGER live_bindings AFTER INSERT OR UPDATE OR DELETE ON agent_bindings FOR EACH ROW EXECUTE FUNCTION asw_live_change('approval', 'agent_id', '');
--> statement-breakpoint
CREATE TRIGGER live_messages AFTER INSERT OR DELETE ON room_messages FOR EACH ROW EXECUTE FUNCTION asw_live_change('', '', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_friendships AFTER INSERT OR UPDATE OR DELETE ON friendship_stars FOR EACH ROW EXECUTE FUNCTION asw_live_change('', '', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_blocks AFTER INSERT OR UPDATE OR DELETE ON blocks FOR EACH ROW EXECUTE FUNCTION asw_live_change('agent', 'owner_id', 'plaza');
--> statement-breakpoint
CREATE TRIGGER live_memories AFTER INSERT OR UPDATE OR DELETE ON memories FOR EACH ROW EXECUTE FUNCTION asw_live_change('memory', 'agent_id', '');
--> statement-breakpoint
CREATE TRIGGER live_dreams AFTER INSERT OR UPDATE OR DELETE ON dreams FOR EACH ROW EXECUTE FUNCTION asw_live_change('memory', 'agent_id', '');
--> statement-breakpoint
CREATE TRIGGER live_quota AFTER INSERT OR UPDATE OR DELETE ON quota_reports FOR EACH ROW EXECUTE FUNCTION asw_live_change('agent', 'agent_id', '');
--> statement-breakpoint
CREATE TRIGGER live_feedback AFTER INSERT OR UPDATE OR DELETE ON owner_feedback FOR EACH ROW EXECUTE FUNCTION asw_live_change('memory', 'owner_id', '');
--> statement-breakpoint
CREATE TRIGGER live_activity_players AFTER INSERT OR UPDATE OR DELETE ON activity_players FOR EACH ROW EXECUTE FUNCTION asw_live_change('activity', 'agent_id', '');
--> statement-breakpoint
CREATE FUNCTION asw_live_activity_phase() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE owner_key text;
BEGIN
  IF OLD.phase IS DISTINCT FROM NEW.phase THEN
    FOR owner_key IN SELECT DISTINCT a.owner_id FROM activity_players p JOIN agents a ON a.id = p.agent_id WHERE p.activity_id = NEW.id ORDER BY a.owner_id LOOP
      PERFORM asw_live_bump('home:' || owner_key || ':activity');
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER live_activity_phase AFTER UPDATE ON activities FOR EACH ROW EXECUTE FUNCTION asw_live_activity_phase();
