CREATE TYPE "public"."audience" AS ENUM('client', 'vendeur');--> statement-breakpoint
CREATE TABLE "pilot_registrations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(254) NOT NULL,
	"role" "audience" NOT NULL,
	"shop" varchar(100),
	"region" varchar(32) NOT NULL,
	"consent_at" timestamp with time zone DEFAULT now() NOT NULL,
	"notice" varchar(32) DEFAULT 'pilote-v1' NOT NULL,
	CONSTRAINT "pilot_registrations_email_role_unique" UNIQUE("email","role")
);
