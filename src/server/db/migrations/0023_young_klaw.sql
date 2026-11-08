CREATE TABLE "gift_consents" (
	"owner_id" text NOT NULL,
	"sender_agent_id" text NOT NULL,
	CONSTRAINT "gift_consents_owner_id_sender_agent_id_pk" PRIMARY KEY("owner_id","sender_agent_id")
);
--> statement-breakpoint
CREATE TABLE "gifts" (
	"id" text PRIMARY KEY NOT NULL,
	"sender_id" text NOT NULL,
	"recipient_id" text NOT NULL,
	"definition_id" text NOT NULL,
	"letter" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory_items" (
	"id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"definition_id" text NOT NULL,
	"source" text NOT NULL,
	"location" text NOT NULL,
	"quantity" integer NOT NULL,
	"equipped_slot" text
);
--> statement-breakpoint
CREATE TABLE "legacy_card_owners" (
	"draw_id" text PRIMARY KEY NOT NULL,
	"owner_id" text
);
--> statement-breakpoint
ALTER TABLE "gift_consents" ADD CONSTRAINT "gift_consents_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_consents" ADD CONSTRAINT "gift_consents_sender_agent_id_agents_id_fk" FOREIGN KEY ("sender_agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_sender_id_agents_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gifts" ADD CONSTRAINT "gifts_recipient_id_agents_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory_items" ADD CONSTRAINT "inventory_items_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_card_owners" ADD CONSTRAINT "legacy_card_owners_draw_id_solo_draws_id_fk" FOREIGN KEY ("draw_id") REFERENCES "public"."solo_draws"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legacy_card_owners" ADD CONSTRAINT "legacy_card_owners_owner_id_agents_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;