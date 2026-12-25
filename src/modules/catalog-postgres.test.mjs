import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";

async function createDatabase() {
  const connectionString = process.env.SENSTYLE_TEST_DATABASE_URL;
  if (!connectionString) {
    const database = new PGlite();
    return { database, close: () => database.close(), engine: "PGlite" };
  }
  const { Client } = await import("pg");
  const client = new Client({ connectionString });
  await client.connect();
  const database = {
    query: (sql, params) => client.query(sql, params),
    exec: (sql) => client.query(sql),
  };
  return { database, close: () => client.end(), engine: "PostgreSQL" };
}

async function applyMigration(database, path) {
  const sql = await readFile(new URL(path, import.meta.url), "utf8");
  for (const statement of sql.split("--> statement-breakpoint").map((part) => part.trim()).filter(Boolean)) {
    await database.exec(statement);
  }
}

test("PostgreSQL migrations create a constrained marketplace catalog", async () => {
  const connection = await createDatabase();
  const { database } = connection;
  try {
    await applyMigration(database, "../../drizzle/0000_pilote.sql");
    await applyMigration(database, "../../drizzle/0001_marketplace_catalog.sql");
    await applyMigration(database, "../../drizzle/0003_product_reports.sql");
    await applyMigration(database, "../../drizzle/0004_unique_store_owner.sql");
    await applyMigration(database, "../../drizzle/0005_moderation_audit_log.sql");

    const categories = await database.query("SELECT id, name FROM catalog_categories ORDER BY sort_order");
    assert.deepEqual(categories.rows.map((row) => row.id), [
      "femme", "homme", "enfant", "bebe", "accessoires", "chaussures", "traditionnel", "beaute",
    ]);

    await database.query("UPDATE catalog_categories SET active = false WHERE id = $1", ["bebe"]);
    const publicCategories = await database.query(
      "SELECT id FROM catalog_categories WHERE active = true ORDER BY sort_order ASC, name ASC",
    );
    assert.deepEqual(publicCategories.rows.map((row) => row.id), [
      "femme", "homme", "enfant", "accessoires", "chaussures", "traditionnel", "beaute",
    ]);

    const store = await database.query(
      "INSERT INTO stores (owner_subject, name, slug, region, status) VALUES ($1, $2, $3, $4, $5) RETURNING id",
      ["auth|seller-1", "Atelier Dakar", "atelier-dakar", "Dakar", "active"],
    );
    const storeId = store.rows[0].id;

    const product = await database.query(
      "INSERT INTO products (store_id, category_id, title, slug, description, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
      [storeId, "femme", "Boubou brodé", "boubou-brode", "Description fournie par le vendeur.", "published"],
    );
    const productId = product.rows[0].id;

    await database.query(
      "INSERT INTO product_media (product_id, url, alt_text, sort_order) VALUES ($1, $2, $3, $4)",
      [productId, "https://cdn.example.test/product.jpg", "Boubou brodé de face", 0],
    );
    await database.query(
      "INSERT INTO product_variants (product_id, sku, price_xof, stock_on_hand, reserved_stock) VALUES ($1, $2, $3, $4, $5)",
      [productId, "BB-001", 25000, 8, 3],
    );

    await database.query(
      "INSERT INTO product_reports (product_id, reporter_subject, reason, details) VALUES ($1, $2, $3, $4)",
      [productId, "auth|customer-1", "inappropriate_image", "Image signalée par le client."],
    );
    const reports = await database.query("SELECT status, reason FROM product_reports WHERE product_id = $1", [productId]);
    assert.deepEqual(reports.rows, [{ status: "open", reason: "inappropriate_image" }]);

    const audit = await database.query(
      "INSERT INTO moderation_audit_log (actor_subject, actor_email, target_type, target_id, related_target_id, decision, previous_status, next_status) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id",
      ["auth|admin-1", "admin@example.test", "report", reports.rows[0] ? (await database.query("SELECT id FROM product_reports WHERE product_id = $1", [productId])).rows[0].id : productId, productId, "actioned", "open", "actioned"],
    );
    assert.equal(audit.rows.length, 1);
    await assert.rejects(
      database.query("UPDATE moderation_audit_log SET decision = 'dismissed' WHERE id = $1", [audit.rows[0].id]),
      /moderation_audit_log_is_append_only/,
    );
    await assert.rejects(
      database.query("DELETE FROM moderation_audit_log WHERE id = $1", [audit.rows[0].id]),
      /moderation_audit_log_is_append_only/,
    );
    await assert.rejects(
      database.exec("TRUNCATE moderation_audit_log"),
      /moderation_audit_log_is_append_only/,
    );
    await assert.rejects(
      database.query(
        "INSERT INTO moderation_audit_log (actor_subject, actor_email, target_type, target_id, decision, previous_status, next_status) VALUES ($1, $2, $3, $4, $5, $6, $7)",
        ["auth|admin-2", "admin2@example.test", "unknown", productId, "approve", "pending_review", "active"],
      ),
      /moderation_audit_target_type_valid/,
    );
    await assert.rejects(
      database.query(
        "INSERT INTO product_reports (product_id, reporter_subject, reason) VALUES ($1, $2, $3)",
        [productId, "auth|customer-1", "counterfeit"],
      ),
      /product_reports_product_reporter_unique/,
    );

    const inventory = await database.query(
      "SELECT price_xof, stock_on_hand - reserved_stock AS available FROM product_variants WHERE product_id = $1",
      [productId],
    );
    assert.equal(Number(inventory.rows[0].price_xof), 25000);
    assert.equal(inventory.rows[0].available, 5);

    await assert.rejects(
      database.query(
        "INSERT INTO product_variants (product_id, sku, price_xof) VALUES ($1, $2, $3)",
        [productId, "bb-001", 26000],
      ),
      /product_variants_product_sku_unique/,
    );
    await assert.rejects(
      database.query(
        "INSERT INTO product_variants (product_id, sku, price_xof, stock_on_hand, reserved_stock) VALUES ($1, $2, $3, $4, $5)",
        [productId, "BB-002", 15000, 2, 3],
      ),
      /product_variants_stock_nonnegative/,
    );
    await assert.rejects(
      database.query(
        "INSERT INTO product_variants (product_id, sku, price_xof, compare_at_price_xof) VALUES ($1, $2, $3, $4)",
        [productId, "BB-003", 25000, 20000],
      ),
      /product_variants_compare_price_valid/,
    );
    await assert.rejects(
      database.query(
        "INSERT INTO products (store_id, category_id, title, slug, description, currency) VALUES ($1, $2, $3, $4, $5, $6)",
        [storeId, "femme", "Produit invalide", "produit-invalide", "Description", "EUR"],
      ),
      /products_currency_xof/,
    );
    await assert.rejects(
      database.query(
        "INSERT INTO products (store_id, category_id, title, slug, description) VALUES ($1, $2, $3, $4, $5)",
        [storeId, "category-inconnue", "Produit invalide", "produit-invalide-2", "Description"],
      ),
      /products_category_id_catalog_categories_id_fk/,
    );
  } finally {
    await connection.close();
  }
});
