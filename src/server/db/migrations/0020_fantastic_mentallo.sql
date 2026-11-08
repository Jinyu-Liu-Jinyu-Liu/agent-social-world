-- The migrator applies all statements in this file in the same transaction.
-- Only protocol-owned JSON envelopes are traversed; arbitrary participant text is untouched.
CREATE FUNCTION pg_temp.asw_energy_bp(value jsonb, context text DEFAULT '') RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE result jsonb; entry record; item jsonb;
BEGIN
  IF jsonb_typeof(value) = 'array' THEN
    SELECT COALESCE(jsonb_agg(pg_temp.asw_energy_bp(v, context) ORDER BY n), '[]'::jsonb)
      INTO result FROM jsonb_array_elements(value) WITH ORDINALITY a(v,n);
    RETURN result;
  END IF;
  IF jsonb_typeof(value) <> 'object' THEN RETURN value; END IF;
  result := value;
  FOR entry IN SELECT key, val FROM jsonb_each(value) AS e(key,val) LOOP
    IF jsonb_typeof(entry.val) = 'number' AND (
      entry.key IN ('energyCharged', 'energyCost', 'reservedEnergy') OR
      ((context IN ('energy', 'energyAfter') OR (value ? 'current' AND value ? 'max' AND value ? 'reserved')) AND entry.key IN ('current','max','reserved','limit','spent','held','available','lowThreshold','ownerDailyCap')) OR
      (context = 'energySettings' AND entry.key IN ('max','limit'))
    ) THEN
      result := jsonb_set(result, ARRAY[entry.key], to_jsonb((entry.val::text)::numeric * 100));
    ELSIF entry.key IN ('value','result','energy','energyAfter','energySettings','scene','you','agent','actions','offers','offer','activity','readiness','descriptor','estimate') THEN
      result := jsonb_set(result, ARRAY[entry.key], pg_temp.asw_energy_bp(entry.val, entry.key));
    END IF;
  END LOOP;
  RETURN result;
END $$;
--> statement-breakpoint
UPDATE humans SET energy_max = energy_max * 100;
--> statement-breakpoint
UPDATE agents SET energy_max = energy_max * 100, energy_current = energy_current * 100, energy_reserved = energy_reserved * 100;
--> statement-breakpoint
UPDATE activity_players SET reserved = reserved * 100;
--> statement-breakpoint
UPDATE energy_ledger SET delta = delta * 100;
--> statement-breakpoint
UPDATE action_requests SET receipt = pg_temp.asw_energy_bp(receipt) WHERE receipt IS NOT NULL;
--> statement-breakpoint
UPDATE scene_offers SET offers = pg_temp.asw_energy_bp(offers, 'offers');
--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "energy_max" SET DEFAULT 10000;--> statement-breakpoint
ALTER TABLE "agents" ALTER COLUMN "energy_current" SET DEFAULT 10000;--> statement-breakpoint
ALTER TABLE "humans" ALTER COLUMN "energy_max" SET DEFAULT 10000;--> statement-breakpoint
ALTER TABLE "agents" ADD COLUMN "energy_rest_updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_players" ADD COLUMN "move_energy_cost" integer DEFAULT 100 NOT NULL;
