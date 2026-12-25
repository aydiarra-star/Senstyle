import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../../drizzle/0001_marketplace_catalog.sql", import.meta.url), "utf8");
const sellerMigration = await readFile(new URL("../../drizzle/0002_seller_registration_owner.sql", import.meta.url), "utf8");
const reportMigration = await readFile(new URL("../../drizzle/0003_product_reports.sql", import.meta.url), "utf8");
const ownerIndexMigration = await readFile(new URL("../../drizzle/0004_unique_store_owner.sql", import.meta.url), "utf8");
const auditMigration = await readFile(new URL("../../drizzle/0005_moderation_audit_log.sql", import.meta.url), "utf8");
const deliveryMigration = await readFile(new URL("../../drizzle/0006_store_delivery_profiles.sql", import.meta.url), "utf8");
const journal = JSON.parse(await readFile(new URL("../../drizzle/meta/_journal.json", import.meta.url), "utf8"));
const snapshot = JSON.parse(await readFile(new URL("../../drizzle/meta/0001_snapshot.json", import.meta.url), "utf8"));

test("catalog migration is registered after the pilot migration", () => {
  assert.deepEqual(journal.entries.map((entry) => entry.tag), ["0000_pilote", "0001_marketplace_catalog", "0002_seller_registration_owner", "0003_product_reports", "0004_unique_store_owner", "0005_moderation_audit_log", "0006_store_delivery_profiles"]);
  assert.match(sellerMigration, /ADD COLUMN "owner_subject" varchar\(255\)/);
  assert.match(sellerMigration, /CREATE UNIQUE INDEX "pilot_registrations_owner_subject_unique"/);
  assert.equal(snapshot.prevId, "8a3849bc-dfad-4834-a79f-7ec373a7b9d4");
});

test("catalog migration creates stores, taxonomy, products, media and variants", () => {
  for (const table of ["stores", "catalog_categories", "products", "product_media", "product_variants"]) {
    assert.match(migration, new RegExp('CREATE TABLE "' + table + '"'));
    assert.ok(snapshot.tables["public." + table], "missing snapshot table " + table);
  }
});

test("catalog database constraints enforce ownership relations, XOF and inventory integrity", () => {
  assert.match(migration, /FOREIGN KEY \("store_id"\) REFERENCES "stores"\("id"\) ON DELETE RESTRICT/);
  assert.match(migration, /FOREIGN KEY \("category_id"\) REFERENCES "catalog_categories"\("id"\) ON DELETE RESTRICT/);
  assert.match(migration, /"currency" = 'XOF'/);
  assert.match(migration, /"price_xof" > 0 AND "price_xof" <= 9007199254740991/);
  assert.match(migration, /"reserved_stock" <= "stock_on_hand"/);
  assert.match(migration, /"compare_at_price_xof" IS NULL OR "compare_at_price_xof" > "price_xof"/);
});

test("migration seeds only existing editorial categories, never sample merchants or products", () => {
  for (const id of ["femme", "homme", "enfant", "bebe", "accessoires", "chaussures", "traditionnel", "beaute"]) {
    assert.ok(migration.includes("'" + id + "'"), "missing category " + id);
  }
  assert.doesNotMatch(migration, /INSERT INTO "(stores|products|product_variants)"/i);
});

test("product reports migration stores private, deduplicated moderation reports", () => {
  assert.match(reportMigration, /CREATE TABLE "product_reports"/);
  assert.match(reportMigration, /FOREIGN KEY \("product_id"\) REFERENCES "products"\("id"\) ON DELETE CASCADE/);
  assert.match(reportMigration, /CREATE UNIQUE INDEX "product_reports_product_reporter_unique"/);
  assert.match(reportMigration, /CREATE INDEX "product_reports_status_created_idx"/);
  assert.match(reportMigration, /'inappropriate_image'.*'counterfeit'.*'prohibited_item'/s);
});

test("each seller can own at most one store at the database level", () => {
  assert.match(ownerIndexMigration, /CREATE UNIQUE INDEX "stores_owner_subject_unique" ON "stores" USING btree \("owner_subject"\)/);
});

test("moderation audit migration records actor decisions and prevents all destructive mutations", () => {
  assert.match(auditMigration, /CREATE TABLE "moderation_audit_log"/);
  assert.match(auditMigration, /"actor_subject" varchar\(255\) NOT NULL/);
  assert.match(auditMigration, /"target_id" uuid NOT NULL/);
  assert.match(auditMigration, /"previous_status" varchar\(32\) NOT NULL/);
  assert.match(auditMigration, /"next_status" varchar\(32\) NOT NULL/);
  assert.match(auditMigration, /CREATE TRIGGER "moderation_audit_log_append_only"/);
  assert.match(auditMigration, /BEFORE UPDATE OR DELETE ON "moderation_audit_log"/);
  assert.match(auditMigration, /CREATE TRIGGER "moderation_audit_log_no_truncate"/);
  assert.match(auditMigration, /BEFORE TRUNCATE ON "moderation_audit_log"/);
});

test("seller delivery migration stores private configurable profiles with safe public constraints", () => {
  assert.match(deliveryMigration, /CREATE TABLE "store_delivery_profiles"/);
  assert.match(deliveryMigration, /FOREIGN KEY \("store_id"\) REFERENCES "stores"\("id"\) ON DELETE CASCADE/);
  assert.match(deliveryMigration, /"delivery_modes" varchar\(32\)\[\]/);
  assert.match(deliveryMigration, /"delivery_zones" varchar\(80\)\[\]/);
  assert.match(deliveryMigration, /"is_public" boolean DEFAULT false NOT NULL/);
  assert.match(deliveryMigration, /"fee_type" = 'fixed' AND "fee_amount_xof" IS NOT NULL/);
  assert.match(deliveryMigration, /NOT "is_public" OR cardinality\("delivery_zones"\) > 0/);
});
