CREATE TABLE "friend_invite_claims" (
	"invite_id" text NOT NULL,
	"human_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "friend_invite_claims_invite_id_human_id_pk" PRIMARY KEY("invite_id","human_id")
);
--> statement-breakpoint
CREATE TABLE "friend_invites" (
	"id" text PRIMARY KEY NOT NULL,
	"token_hash" text NOT NULL,
	"owner_id" text NOT NULL,
	"agent_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"max_uses" integer DEFAULT 1 NOT NULL,
	"uses" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "friend_invites_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "human_friendships" (
	"first_human" text NOT NULL,
	"second_human" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "human_friendships_first_human_second_human_pk" PRIMARY KEY("first_human","second_human")
);
--> statement-breakpoint
ALTER TABLE "friend_invite_claims" ADD CONSTRAINT "friend_invite_claims_invite_id_friend_invites_id_fk" FOREIGN KEY ("invite_id") REFERENCES "public"."friend_invites"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_invite_claims" ADD CONSTRAINT "friend_invite_claims_human_id_humans_id_fk" FOREIGN KEY ("human_id") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_invites" ADD CONSTRAINT "friend_invites_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_invites" ADD CONSTRAINT "friend_invites_agent_id_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."agents"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "human_friendships" ADD CONSTRAINT "human_friendships_first_human_humans_id_fk" FOREIGN KEY ("first_human") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "human_friendships" ADD CONSTRAINT "human_friendships_second_human_humans_id_fk" FOREIGN KEY ("second_human") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;