import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../../drizzle/0001_marketplace_catalog.sql", import.meta.url), "utf8");
const journal = JSON.parse(await readFile(new URL("../../drizzle/meta/_journal.json", import.meta.url), "utf8"));
const snapshot = JSON.parse(await readFile(new URL("../../drizzle/meta/0001_snapshot.json", import.meta.url), "utf8"));

test("catalog migration is registered after the pilot migration", () => {
  assert.deepEqual(journal.entries.map((entry) => entry.tag), ["0000_pilote", "0001_marketplace_catalog"]);
  assert.equal(snapshot.prevId, "8a3849bc-dfad-4834-a79f-7ec373a7b9d4");
});

test("catalog migration creates stores, taxonomy, products, media and variants", () => {
  for (const table of ["stores", "catalog_categories", "products", "product_media", "product_variants"]) {
    assert.match(migration, new RegExp(`CREATE TABLE "${table}"`));
    assert.ok(snapshot.tables[`public.${table}`], `missing snapshot table ${table}`);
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

test("migration seeds only the six existing editorial category universes", () => {
  for (const id of ["femme", "homme", "enfant", "bebe", "accessoires", "chaussures"]) assert.match(migration, new RegExp(`\\\\'${id}\\\\'`));
  assert.doesNotMatch(migration, /INSERT INTO "(stores|products|product_variants)"/i);
});

test("migration contains no seeded sample shops or products", () => {
  assert.doesNotMatch(migration, /INSERT INTO/i);
});
