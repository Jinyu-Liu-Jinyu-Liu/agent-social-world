CREATE TABLE "creation_likes" (
	"owner_id" text NOT NULL,
	"collectible_id" text NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	CONSTRAINT "creation_likes_owner_id_collectible_id_pk" PRIMARY KEY("owner_id","collectible_id")
);
--> statement-breakpoint
CREATE TABLE "ranking_consent" (
	"owner_id" text PRIMARY KEY NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "creation_likes" ADD CONSTRAINT "creation_likes_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ranking_consent" ADD CONSTRAINT "ranking_consent_owner_id_humans_id_fk" FOREIGN KEY ("owner_id") REFERENCES "public"."humans"("id") ON DELETE cascade ON UPDATE no action;