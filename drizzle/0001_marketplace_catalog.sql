CREATE TYPE "public"."store_status" AS ENUM('pending_review', 'active', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."product_status" AS ENUM('draft', 'pending_review', 'published', 'paused', 'archived');--> statement-breakpoint
CREATE TABLE "stores" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "owner_subject" varchar(255) NOT NULL,
  "name" varchar(120) NOT NULL,
  "slug" varchar(80) NOT NULL,
  "description" text,
  "region" varchar(32) NOT NULL,
  "status" "store_status" DEFAULT 'pending_review' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "stores_slug_nonempty" CHECK (length(trim("slug")) > 0),
  CONSTRAINT "stores_name_nonempty" CHECK (length(trim("name")) > 0)
);--> statement-breakpoint
CREATE UNIQUE INDEX "stores_slug_unique" ON "stores" USING btree ("slug");--> statement-breakpoint
CREATE INDEX "stores_owner_subject_idx" ON "stores" USING btree ("owner_subject");--> statement-breakpoint
CREATE INDEX "stores_status_region_idx" ON "stores" USING btree ("status","region");--> statement-breakpoint
CREATE TABLE "catalog_categories" (
  "id" varchar(64) PRIMARY KEY NOT NULL,
  "name" varchar(100) NOT NULL,
  "slug" varchar(100) NOT NULL,
  "parent_id" varchar(64),
  "active" boolean DEFAULT true NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "catalog_categories_name_nonempty" CHECK (length(trim("name")) > 0)
);--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_categories_slug_unique" ON "catalog_categories" USING btree ("slug");--> statement-breakpoint
INSERT INTO "catalog_categories" ("id", "name", "slug", "sort_order") VALUES
  ('femme', 'Femme', 'femme', 10),
  ('homme', 'Homme', 'homme', 20),
  ('enfant', 'Enfant', 'enfant', 30),
  ('bebe', 'Bébé', 'bebe', 40),
  ('accessoires', 'Accessoires', 'accessoires', 50),
  ('chaussures', 'Chaussures', 'chaussures', 60),
  ('traditionnel', 'Tenues traditionnelles', 'tenues-traditionnelles', 70),
  ('beaute', 'Beauté', 'beaute', 80);--> statement-breakpoint
CREATE INDEX "catalog_categories_parent_idx" ON "catalog_categories" USING btree ("parent_id");--> statement-breakpoint
CREATE TABLE "products" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "store_id" uuid NOT NULL,
  "category_id" varchar(64) NOT NULL,
  "title" varchar(180) NOT NULL,
  "slug" varchar(180) NOT NULL,
  "description" text NOT NULL,
  "status" "product_status" DEFAULT 'draft' NOT NULL,
  "currency" varchar(3) DEFAULT 'XOF' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "published_at" timestamp with time zone,
  CONSTRAINT "products_title_nonempty" CHECK (length(trim("title")) > 0),
  CONSTRAINT "products_slug_nonempty" CHECK (length(trim("slug")) > 0),
  CONSTRAINT "products_currency_xof" CHECK ("currency" = 'XOF'),
  CONSTRAINT "products_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "stores"("id") ON DELETE RESTRICT,
  CONSTRAINT "products_category_id_catalog_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "catalog_categories"("id") ON DELETE RESTRICT
);--> statement-breakpoint
CREATE UNIQUE INDEX "products_store_slug_unique" ON "products" USING btree ("store_id","slug");--> statement-breakpoint
CREATE INDEX "products_category_status_idx" ON "products" USING btree ("category_id","status");--> statement-breakpoint
CREATE INDEX "products_store_status_updated_idx" ON "products" USING btree ("store_id","status","updated_at");--> statement-breakpoint
CREATE TABLE "product_media" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL,
  "url" varchar(2048) NOT NULL,
  "alt_text" varchar(240) NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "product_media_url_nonempty" CHECK (length(trim("url")) > 0),
  CONSTRAINT "product_media_alt_nonempty" CHECK (length(trim("alt_text")) > 0),
  CONSTRAINT "product_media_order_nonnegative" CHECK ("sort_order" >= 0),
  CONSTRAINT "product_media_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
);--> statement-breakpoint
CREATE INDEX "product_media_product_order_idx" ON "product_media" USING btree ("product_id","sort_order");--> statement-breakpoint
CREATE TABLE "product_variants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL,
  "sku" varchar(80) NOT NULL,
  "label" varchar(120),
  "price_xof" bigint NOT NULL,
  "compare_at_price_xof" bigint,
  "stock_on_hand" integer DEFAULT 0 NOT NULL,
  "reserved_stock" integer DEFAULT 0 NOT NULL,
  "active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "product_variants_sku_nonempty" CHECK (length(trim("sku")) > 0),
  CONSTRAINT "product_variants_price_positive" CHECK ("price_xof" > 0 AND "price_xof" <= 9007199254740991),
  CONSTRAINT "product_variants_compare_price_valid" CHECK ("compare_at_price_xof" IS NULL OR "compare_at_price_xof" > "price_xof"),
  CONSTRAINT "product_variants_stock_nonnegative" CHECK ("stock_on_hand" >= 0 AND "reserved_stock" >= 0 AND "reserved_stock" <= "stock_on_hand"),
  CONSTRAINT "product_variants_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
);--> statement-breakpoint
CREATE UNIQUE INDEX "product_variants_product_sku_unique" ON "product_variants" USING btree ("product_id",lower("sku"));--> statement-breakpoint
CREATE INDEX "product_variants_product_active_idx" ON "product_variants" USING btree ("product_id","active");--> statement-breakpoint
