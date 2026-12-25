CREATE TYPE "public"."product_report_reason" AS ENUM('inappropriate_image', 'counterfeit', 'prohibited_item', 'misleading_listing', 'stolen_content', 'other');--> statement-breakpoint
CREATE TYPE "public"."product_report_status" AS ENUM('open', 'reviewing', 'actioned', 'dismissed');--> statement-breakpoint
CREATE TABLE "product_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL,
  "reporter_subject" varchar(255) NOT NULL,
  "reason" "product_report_reason" NOT NULL,
  "details" varchar(1000),
  "status" "product_report_status" DEFAULT 'open' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "reviewed_at" timestamp with time zone,
  CONSTRAINT "product_reports_details_length" CHECK ("details" IS NULL OR length(trim("details")) <= 1000),
  CONSTRAINT "product_reports_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "products"("id") ON DELETE CASCADE
);--> statement-breakpoint
CREATE UNIQUE INDEX "product_reports_product_reporter_unique" ON "product_reports" USING btree ("product_id","reporter_subject");--> statement-breakpoint
CREATE INDEX "product_reports_status_created_idx" ON "product_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "product_reports_product_status_idx" ON "product_reports" USING btree ("product_id","status");--> statement-breakpoint
