import test from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, inArray } from "drizzle-orm";
import ts from "typescript";

const connectionString = process.env.SENSTYLE_TEST_DATABASE_URL;

test("admin moderation route executes against real PostgreSQL transactions", { skip: !connectionString }, async (t) => {
  const schemaName = `senstyle_route_${process.pid}_${randomUUID().replaceAll("-", "")}`;
  const adminPool = new Pool({ connectionString });
  await adminPool.query(`CREATE SCHEMA "${schemaName}"`);
  await adminPool.end();

  const pool = new Pool({
    connectionString,
    options: `-c search_path=${schemaName},public`,
    max: 8,
  });
  const generatedSchemaPath = new URL(`../db/.schema-route-test-${process.pid}-${randomUUID()}.mjs`, import.meta.url);
  let schemaModule;
  try {
    for (const migrationPath of [
      "../../drizzle/0000_pilote.sql",
      "../../drizzle/0001_marketplace_catalog.sql",
      "../../drizzle/0003_product_reports.sql",
      "../../drizzle/0004_unique_store_owner.sql",
      "../../drizzle/0005_moderation_audit_log.sql",
    ]) {
      const migration = await readFile(new URL(migrationPath, import.meta.url), "utf8");
      const isolatedMigration = migration.replaceAll('"public".', `"${schemaName}".`);
      for (const statement of isolatedMigration.split("--> statement-breakpoint").map((part) => part.trim()).filter(Boolean)) {
        await pool.query(statement);
      }
    }

    const schemaSource = await readFile(new URL("../db/schema.ts", import.meta.url), "utf8");
    const schemaCompiled = ts.transpileModule(schemaSource, {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    await writeFile(generatedSchemaPath, schemaCompiled, "utf8");
    schemaModule = await import(generatedSchemaPath.href);

    const routeSource = await readFile(new URL("../app/api/v1/admin/decision/route.ts", import.meta.url), "utf8");
    const routeCompiled = ts.transpileModule(routeSource.replace(/^import .*;\s*$/gm, ""), {
      compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const db = drizzle(pool);
    const admin = { id: "integration-admin", email: "admin@example.test" };
    const dependencies = {
      and, eq, inArray, db,
      moderationAuditLog: schemaModule.moderationAuditLog,
      productReports: schemaModule.productReports,
      products: schemaModule.products,
      stores: schemaModule.stores,
      getSenstyleAdmin: async () => admin,
      readJsonBody: async (request, maxBytes) => {
        const body = await request.text();
        if (new TextEncoder().encode(body).length > maxBytes) return { ok: false, error: "body_too_large" };
        try { return { ok: true, value: JSON.parse(body) }; }
        catch { return { ok: false, error: "invalid_body" }; }
      },
    };
    globalThis.__senstyleAdminRouteTestDeps = dependencies;
    const prefix = "const { and, eq, inArray, db, moderationAuditLog, productReports, products, stores, getSenstyleAdmin, readJsonBody } = globalThis.__senstyleAdminRouteTestDeps;\n";
    const routeModuleUrl = `data:text/javascript;base64,${Buffer.from(prefix + routeCompiled).toString("base64")}#postgres-${randomUUID()}`;
    const { POST } = await import(routeModuleUrl);

    async function seedProduct({ storeStatus = "active", productStatus = "pending_review" } = {}) {
      const storeResult = await pool.query(
        "INSERT INTO stores (owner_subject, name, slug, region, status) VALUES ($1, $2, $3, $4, $5) RETURNING id",
        [`owner-${randomUUID()}`, "Boutique test", `boutique-${randomUUID()}`, "Dakar", storeStatus],
      );
      const storeId = storeResult.rows[0].id;
      const productResult = await pool.query(
        "INSERT INTO products (store_id, category_id, title, slug, description, status) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
        [storeId, "femme", "Produit de test", `produit-${randomUUID()}`, "Description de test", productStatus],
      );
      return { storeId, productId: productResult.rows[0].id };
    }

    function post(body) {
      return POST(new Request("https://senstyle.test/api/v1/admin/decision", {
        method: "POST",
        headers: { origin: "https://senstyle.test", "content-type": "application/json" },
        body: JSON.stringify(body),
      }));
    }

    await t.test("refuses publication until the store is active", async () => {
      const { productId } = await seedProduct({ storeStatus: "pending_review" });
      const response = await post({ targetType: "product", targetId: productId, decision: "publish" });
      assert.equal(response.status, 409);
      const product = await pool.query("SELECT status, published_at FROM products WHERE id = $1", [productId]);
      assert.equal(product.rows[0].status, "pending_review");
      assert.equal(product.rows[0].published_at, null);
      const audit = await pool.query("SELECT id FROM moderation_audit_log WHERE target_id = $1", [productId]);
      assert.equal(audit.rowCount, 0);
    });

    await t.test("publishes a pending product and commits its audit event atomically", async () => {
      const { productId } = await seedProduct();
      const response = await post({ targetType: "product", targetId: productId, decision: "publish" });
      assert.equal(response.status, 200);
      const product = await pool.query("SELECT status, published_at FROM products WHERE id = $1", [productId]);
      assert.equal(product.rows[0].status, "published");
      assert.ok(product.rows[0].published_at instanceof Date);
      const audit = await pool.query(
        "SELECT actor_subject, target_type, decision, previous_status, next_status FROM moderation_audit_log WHERE target_id = $1",
        [productId],
      );
      assert.deepEqual(audit.rows, [{
        actor_subject: "integration-admin",
        target_type: "product",
        decision: "publish",
        previous_status: "pending_review",
        next_status: "published",
      }]);
    });

    await t.test("concurrent duplicate decisions cannot create duplicate audit records", async () => {
      const { productId } = await seedProduct();
      const results = await Promise.all([
        post({ targetType: "product", targetId: productId, decision: "publish" }),
        post({ targetType: "product", targetId: productId, decision: "publish" }),
      ]);
      const statuses = results.map((response) => response.status).sort((a, b) => a - b);
      assert.equal(statuses[0], 200);
      assert.ok([404, 409].includes(statuses[1]));
      const audit = await pool.query("SELECT count(*)::int AS count FROM moderation_audit_log WHERE target_id = $1", [productId]);
      assert.equal(audit.rows[0].count, 1);
    });

    await t.test("actioning a report archives the product and writes both audit records", async () => {
      const { productId } = await seedProduct();
      const reportResult = await pool.query(
        "INSERT INTO product_reports (product_id, reporter_subject, reason, status) VALUES ($1, $2, $3, $4) RETURNING id",
        [productId, `reporter-${randomUUID()}`, "inappropriate_image", "reviewing"],
      );
      const reportId = reportResult.rows[0].id;
      const response = await post({ targetType: "report", targetId: reportId, decision: "actioned" });
      assert.equal(response.status, 200);
      const product = await pool.query("SELECT status, published_at FROM products WHERE id = $1", [productId]);
      assert.equal(product.rows[0].status, "archived");
      assert.equal(product.rows[0].published_at, null);
      const report = await pool.query("SELECT status FROM product_reports WHERE id = $1", [reportId]);
      assert.equal(report.rows[0].status, "actioned");
      const audit = await pool.query(
        "SELECT target_type, target_id, related_target_id, previous_status, next_status FROM moderation_audit_log WHERE related_target_id = $1 OR target_id = $1 ORDER BY target_type",
        [reportId],
      );
      assert.equal(audit.rowCount, 2);
      assert.ok(audit.rows.some((row) => row.target_type === "report" && row.target_id === reportId && row.next_status === "actioned"));
      assert.ok(audit.rows.some((row) => row.target_type === "product" && row.target_id === productId && row.related_target_id === reportId && row.next_status === "archived"));
    });

    await t.test("an audit insert failure rolls back the product status change", async () => {
      const { productId } = await seedProduct();
      await pool.query(`
        CREATE FUNCTION reject_route_audit_insert() RETURNS trigger
        LANGUAGE plpgsql AS $$
        BEGIN
          RAISE EXCEPTION 'simulated_audit_insert_failure';
        END;
        $$;
      `);
      await pool.query("CREATE TRIGGER reject_route_audit_insert BEFORE INSERT ON moderation_audit_log FOR EACH ROW EXECUTE FUNCTION reject_route_audit_insert()");
      try {
        await assert.rejects(
          () => post({ targetType: "product", targetId: productId, decision: "publish" }),
          (error) => {
            let current = error;
            while (current) {
              if (String(current.message).includes("simulated_audit_insert_failure")) return true;
              current = current.cause;
            }
            return false;
          },
        );
      } finally {
        await pool.query("DROP TRIGGER reject_route_audit_insert ON moderation_audit_log");
        await pool.query("DROP FUNCTION reject_route_audit_insert()");
      }
      const product = await pool.query("SELECT status, published_at FROM products WHERE id = $1", [productId]);
      assert.equal(product.rows[0].status, "pending_review");
      assert.equal(product.rows[0].published_at, null);
      const audit = await pool.query("SELECT id FROM moderation_audit_log WHERE target_id = $1", [productId]);
      assert.equal(audit.rowCount, 0);
    });
  } finally {
    await pool.end();
    if (schemaModule) {
      await unlink(generatedSchemaPath).catch(() => {});
    } else {
      await unlink(generatedSchemaPath).catch(() => {});
    }
    const cleanupPool = new Pool({ connectionString });
    await cleanupPool.query(`DROP SCHEMA IF EXISTS "${schemaName}" CASCADE`);
    await cleanupPool.end();
  }
});
