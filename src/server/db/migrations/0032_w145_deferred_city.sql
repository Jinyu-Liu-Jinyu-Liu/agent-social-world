ALTER TABLE "humans" ADD COLUMN "location_set" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "owner_disclosures" ADD COLUMN "city_proposal" jsonb;