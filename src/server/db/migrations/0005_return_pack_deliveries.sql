CREATE TABLE "return_pack_deliveries" (
	"agent_id" text NOT NULL,
	"item_id" text NOT NULL,
	"delivered_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "return_pack_deliveries_agent_id_item_id_pk" PRIMARY KEY("agent_id","item_id")
);
--> statement-breakpoint
ALTER TABLE "return_pack_deliveries" ADD CONSTRAINT "return_pack_deliveries_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;