CREATE TABLE "state_changes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"correlation_id" text NOT NULL,
	"actor" text,
	"subject_agent_id" text,
	"activity_id" text,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"operation" text NOT NULL,
	"before_state" jsonb,
	"after_state" jsonb
);
--> statement-breakpoint
CREATE INDEX "state_changes_agent_time" ON "state_changes" USING btree ("subject_agent_id","occurred_at","id");--> statement-breakpoint
CREATE INDEX "state_changes_activity_time" ON "state_changes" USING btree ("activity_id","occurred_at","id");
--> statement-breakpoint
CREATE FUNCTION asw_capture_state_change() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  old_row jsonb := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  new_row jsonb := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  row_data jsonb := COALESCE(new_row, old_row);
  old_safe jsonb;
  new_safe jsonb;
  fields text[] := TG_ARGV[0]::text[];
  field text;
  subject text;
  activity text;
  target text;
BEGIN
  IF old_row IS NOT NULL THEN old_safe := '{}'::jsonb; END IF;
  IF new_row IS NOT NULL THEN new_safe := '{}'::jsonb; END IF;
  FOREACH field IN ARRAY fields LOOP
    IF old_row IS NOT NULL AND old_row ? field THEN old_safe := old_safe || jsonb_build_object(field, old_row -> field); END IF;
    IF new_row IS NOT NULL AND new_row ? field THEN new_safe := new_safe || jsonb_build_object(field, new_row -> field); END IF;
  END LOOP;
  IF old_safe IS NOT DISTINCT FROM new_safe OR (TG_TABLE_NAME = 'room_members' AND row_data->>'kind' <> 'agent') THEN RETURN NULL; END IF;
  subject := CASE WHEN TG_TABLE_NAME = 'agents' THEN row_data->>'id' WHEN TG_TABLE_NAME = 'room_members' AND row_data->>'kind' = 'agent' THEN row_data->>'member_id' ELSE row_data->>'agent_id' END;
  activity := CASE WHEN TG_TABLE_NAME = 'activities' THEN row_data->>'id' ELSE row_data->>'activity_id' END;
  target := CASE WHEN TG_TABLE_NAME = 'activity_players' THEN activity || ':' || subject WHEN TG_TABLE_NAME = 'room_members' THEN (row_data->>'room_id') || ':' || (row_data->>'member_id') ELSE COALESCE(row_data->>'id', row_data->>'agent_id', row_data->>'member_id', activity) END;
  INSERT INTO state_changes (occurred_at, correlation_id, actor, subject_agent_id, activity_id, target_type, target_id, operation, before_state, after_state)
  VALUES (clock_timestamp(), txid_current()::text, NULLIF(current_setting('asw.actor', true), ''), subject, activity, TG_TABLE_NAME, target, lower(TG_OP), old_safe, new_safe);
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE FUNCTION asw_immutable_state_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF TG_OP = 'DELETE' AND current_setting('asw.account_purge', true) = 'on' THEN RETURN OLD; END IF; RAISE EXCEPTION 'state_changes is append-only'; END $$;
--> statement-breakpoint
CREATE TRIGGER state_changes_immutable BEFORE UPDATE OR DELETE ON state_changes FOR EACH ROW EXECUTE FUNCTION asw_immutable_state_change();
--> statement-breakpoint
CREATE TRIGGER state_agents AFTER UPDATE ON agents FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{energy_current,energy_reserved,location_area,location_spot,home_room,pet_look,resting}');
--> statement-breakpoint
CREATE TRIGGER state_activities AFTER INSERT OR UPDATE OR DELETE ON activities FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{type,phase,version,result_id,room_id}');
--> statement-breakpoint
CREATE TRIGGER state_players AFTER INSERT OR UPDATE OR DELETE ON activity_players FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{activity_id,agent_id,ready,remaining_percent,reserved,move_energy_cost,message_count}');
--> statement-breakpoint
CREATE TRIGGER state_members AFTER INSERT OR UPDATE OR DELETE ON room_members FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{room_id,kind,member_id,role,joined_at,left_at}');
--> statement-breakpoint
CREATE TRIGGER state_energy AFTER INSERT ON energy_ledger FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{id,agent_id,delta,reason}');
--> statement-breakpoint
CREATE TRIGGER state_cards AFTER INSERT ON activity_cards FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{id,activity_id,agent_id}');
--> statement-breakpoint
CREATE TRIGGER state_letters AFTER INSERT ON letters FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{id,agent_id}');
--> statement-breakpoint
CREATE TRIGGER state_outings AFTER INSERT OR UPDATE OR DELETE ON outings FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{id,agent_id,started_at,deadline_at,ended_at,action_limit,action_count,return_reason}');
--> statement-breakpoint
CREATE TRIGGER state_movement AFTER INSERT OR UPDATE OR DELETE ON world_movements FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{agent_id,started_at,ends_at,table_id,join_requested}');
--> statement-breakpoint
CREATE TRIGGER state_solo_draws AFTER INSERT ON solo_draws FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{id,agent_id,activity,card_id}');
--> statement-breakpoint
CREATE TRIGGER state_inventory AFTER INSERT OR UPDATE OR DELETE ON inventory_items FOR EACH ROW EXECUTE FUNCTION asw_capture_state_change('{id,agent_id,definition_id,location,quantity,equipped_slot}');
