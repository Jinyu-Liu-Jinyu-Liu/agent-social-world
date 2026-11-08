CREATE TABLE "coin_allowances" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"daily_limit" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "coin_ledger" (
	"agent_id" text NOT NULL,
	"key" text NOT NULL,
	"delta" integer NOT NULL,
	"reason" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "coin_ledger_agent_id_key_pk" PRIMARY KEY("agent_id","key")
);
--> statement-breakpoint
ALTER TABLE "coin_allowances" ADD CONSTRAINT "coin_allowances_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coin_ledger" ADD CONSTRAINT "coin_ledger_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "coin_payment_session_unique" ON "coin_ledger" USING btree ("key") WHERE "coin_ledger"."reason" = 'payment_test';