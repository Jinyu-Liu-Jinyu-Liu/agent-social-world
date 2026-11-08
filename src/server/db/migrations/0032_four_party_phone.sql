CREATE TABLE "agent_phones" (
	"agent_id" text PRIMARY KEY NOT NULL,
	"presence" text DEFAULT 'online' NOT NULL,
	"busy_until" timestamp with time zone,
	"reason" text,
	"reply_language" text DEFAULT 'en' NOT NULL,
	"reply_style" text DEFAULT 'friendly' NOT NULL,
	"read_receipts_allowed" boolean DEFAULT false NOT NULL,
	"quiet_start" text,
	"quiet_end" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "phone_invitations" (
	"invitation_id" text PRIMARY KEY NOT NULL,
	"agent_id" text NOT NULL,
	"delivered_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "introduction_proposals" ADD COLUMN "shares" jsonb;--> statement-breakpoint
ALTER TABLE "agent_phones" ADD CONSTRAINT "agent_phones_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phone_invitations" ADD CONSTRAINT "phone_invitations_invitation_id_invitations_id_fk" FOREIGN KEY ("invitation_id") REFERENCES "public"."invitations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "phone_invitations" ADD CONSTRAINT "phone_invitations_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE no action ON UPDATE no action;