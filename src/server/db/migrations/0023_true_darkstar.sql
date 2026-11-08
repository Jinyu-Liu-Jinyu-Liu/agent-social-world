CREATE TABLE "legacy_card_owners" (
	"draw_id" text PRIMARY KEY NOT NULL,
	"owner_id" text
);
--> statement-breakpoint
ALTER TABLE "legacy_card_owners" ADD CONSTRAINT "legacy_card_owners_draw_id_solo_draws_id_fk" FOREIGN KEY ("draw_id") REFERENCES "public"."solo_draws"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_card_owners" ADD CONSTRAINT "legacy_card_owners_owner_id_agents_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;