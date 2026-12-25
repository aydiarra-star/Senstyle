CREATE TABLE "store_delivery_profiles" (
  "store_id" uuid PRIMARY KEY NOT NULL,
  "delivery_modes" varchar(32)[] DEFAULT ARRAY['seller_delivery']::varchar[] NOT NULL,
  "delivery_zones" varchar(80)[] DEFAULT ARRAY[]::varchar[] NOT NULL,
  "fee_type" varchar(16) DEFAULT 'to_agree' NOT NULL,
  "fee_amount_xof" bigint,
  "estimated_delay" varchar(120),
  "instructions" varchar(500),
  "is_public" boolean DEFAULT false NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "store_delivery_profiles_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE CASCADE,
  CONSTRAINT "store_delivery_modes_valid" CHECK (cardinality("delivery_modes") BETWEEN 1 AND 3 AND "delivery_modes" <@ ARRAY['seller_delivery','pickup','meeting_point']::varchar[]),
  CONSTRAINT "store_delivery_zones_valid" CHECK (cardinality("delivery_zones") <= 20 AND array_position("delivery_zones", '') IS NULL),
  CONSTRAINT "store_delivery_public_requires_zone" CHECK (NOT "is_public" OR cardinality("delivery_zones") > 0),
  CONSTRAINT "store_delivery_fee_type_valid" CHECK ("fee_type" IN ('to_agree','free','fixed','quote')),
  CONSTRAINT "store_delivery_fee_amount_valid" CHECK (("fee_type" = 'fixed' AND "fee_amount_xof" IS NOT NULL AND "fee_amount_xof" > 0 AND "fee_amount_xof" <= 9007199254740991) OR ("fee_type" <> 'fixed' AND "fee_amount_xof" IS NULL)),
  CONSTRAINT "store_delivery_delay_length" CHECK ("estimated_delay" IS NULL OR length(trim("estimated_delay")) BETWEEN 2 AND 120),
  CONSTRAINT "store_delivery_instructions_length" CHECK ("instructions" IS NULL OR length(trim("instructions")) <= 500)
);
