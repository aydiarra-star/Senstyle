import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const routeSource = await readFile(new URL("../app/api/v1/admin/decision/route.ts", import.meta.url), "utf8");
const executableSource = routeSource.replace(/^import .*;\s*$/gm, "");
const compiled = ts.transpileModule(executableSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;

let moduleSequence = 0;
const table = { stores: {}, products: {}, productReports: {}, moderationAuditLog: {} };

function createHarness({ admin = { id: "admin-1", email: "admin@example.test" }, selects = [], updates = [], failAuditAt = 0 } = {}) {
  const state = { transactionCount: 0, committedAudits: [], operations: [], rolledBack: false };
  let auditAttempts = 0;
  const tx = {
    update(name) {
      state.operations.push(["update", name]);
      return {
        set(values) {
          state.operations.push(["set", values]);
          return {
            where(condition) {
              state.operations.push(["where", condition]);
              return {
                async returning() {
                  state.operations.push(["returning"]);
                  return updates.shift() ?? [];
                },
              };
            },
          };
        },
      };
    },
    select(selection) {
      state.operations.push(["select", selection]);
      return {
        from(name) {
          state.operations.push(["from", name]);
          return {
            innerJoin(joined, condition) {
              state.operations.push(["innerJoin", joined, condition]);
              return this;
            },
            where(condition) {
              state.operations.push(["where", condition]);
              return {
                async limit() {
                  state.operations.push(["limit"]);
                  return selects.shift() ?? [];
                },
              };
            },
          };
        },
      };
    },
    insert(name) {
      state.operations.push(["insert", name]);
      return {
        async values(value) {
          auditAttempts += 1;
          state.operations.push(["audit", value]);
          if (failAuditAt === auditAttempts) throw new Error("simulated_audit_write_failure");
          pendingAudits.push(value);
        },
      };
    },
  };
  let pendingAudits = [];
  const db = {
    async transaction(callback) {
      state.transactionCount += 1;
      pendingAudits = [];
      try {
        const result = await callback(tx);
        state.committedAudits.push(...pendingAudits);
        return result;
      } catch (error) {
        state.rolledBack = true;
        pendingAudits = [];
        throw error;
      }
    },
  };
  const deps = {
    and: (...values) => ({ op: "and", values }),
    eq: (left, right) => ({ op: "eq", left, right }),
    inArray: (left, right) => ({ op: "in", left, right }),
    db,
    moderationAuditLog: table.moderationAuditLog,
    productReports: table.productReports,
    products: table.products,
    stores: table.stores,
    getSenstyleAdmin: async () => admin,
    readJsonBody: async (request, maxBytes) => {
      const body = await request.text();
      if (new TextEncoder().encode(body).length > maxBytes) return { ok: false, error: "body_too_large" };
      try { return { ok: true, value: JSON.parse(body) }; }
      catch { return { ok: false, error: "invalid_body" }; }
    },
  };
  return { deps, state };
}

async function loadPost(deps) {
  globalThis.__senstyleAdminRouteTestDeps = deps;
  const prefix = `const { and, eq, inArray, db, moderationAuditLog, productReports, products, stores, getSenstyleAdmin, readJsonBody } = globalThis.__senstyleAdminRouteTestDeps;\n`;
  const source = prefix + compiled;
  const url = `data:text/javascript;base64,${Buffer.from(source).toString("base64")}#case-${++moduleSequence}`;
  return (await import(url)).POST;
}

function request(body, headers = {}) {
  return new Request("https://senstyle.test/api/v1/admin/decision", {
    method: "POST",
    headers: { origin: "https://senstyle.test", "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
}

const productId = "11111111-1111-4111-8111-111111111111";

test("admin decision rejects cross-site requests before opening a transaction", async () => {
  const { deps, state } = createHarness();
  const post = await loadPost(deps);
  const response = await post(request({ targetType: "product", targetId: productId, decision: "publish" }, { "sec-fetch-site": "cross-site" }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "cross_site_request");
  assert.equal(state.transactionCount, 0);
});

test("admin decision requires an exact same-origin header", async () => {
  const { deps, state } = createHarness();
  const post = await loadPost(deps);
  const response = await post(request({ targetType: "product", targetId: productId, decision: "publish" }, { origin: "https://attacker.test" }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "invalid_origin");
  assert.equal(state.transactionCount, 0);
});

test("admin decision denies an unauthenticated or non-allowlisted user", async () => {
  const { deps, state } = createHarness({ admin: null });
  const post = await loadPost(deps);
  const response = await post(request({ targetType: "product", targetId: productId, decision: "publish" }));
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error, "admin_required");
  assert.equal(state.transactionCount, 0);
});

test("admin decision rejects malformed identifiers without touching the database", async () => {
  const { deps, state } = createHarness();
  const post = await loadPost(deps);
  const response = await post(request({ targetType: "product", targetId: "not-a-uuid", decision: "publish" }));
  assert.equal(response.status, 422);
  assert.equal((await response.json()).error, "invalid_target");
  assert.equal(state.transactionCount, 0);
});

test("product publication is blocked while its store is not active", async () => {
  const { deps, state } = createHarness({
    selects: [[{ id: productId, status: "pending_review", storeStatus: "pending_review" }]],
  });
  const post = await loadPost(deps);
  const response = await post(request({ targetType: "product", targetId: productId, decision: "publish" }));
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, "store_must_be_approved_first");
  assert.equal(state.committedAudits.length, 0);
  assert.equal(state.operations.some(([op]) => op === "update"), false);
});

test("successful product publication and its audit event commit in one transaction", async () => {
  const { deps, state } = createHarness({
    selects: [[{ id: productId, status: "pending_review", storeStatus: "active" }]],
    updates: [[{ id: productId }]],
  });
  const post = await loadPost(deps);
  const response = await post(request({ targetType: "product", targetId: productId, decision: "publish" }));
  assert.equal(response.status, 200);
  assert.equal(state.transactionCount, 1);
  assert.equal(state.committedAudits.length, 1);
  assert.deepEqual(
    { actor: state.committedAudits[0].actorSubject, target: state.committedAudits[0].targetType, decision: state.committedAudits[0].decision, before: state.committedAudits[0].previousStatus, after: state.committedAudits[0].nextStatus },
    { actor: "admin-1", target: "product", decision: "publish", before: "pending_review", after: "published" },
  );
});

test("a concurrent product decision returns 409 and writes no audit event", async () => {
  const { deps, state } = createHarness({
    selects: [[{ id: productId, status: "pending_review", storeStatus: "active" }]],
    updates: [[]],
  });
  const post = await loadPost(deps);
  const response = await post(request({ targetType: "product", targetId: productId, decision: "publish" }));
  assert.equal(response.status, 409);
  assert.equal((await response.json()).error, "product_already_reviewed");
  assert.equal(state.committedAudits.length, 0);
});

test("a failed audit write rolls back the moderation transaction", async () => {
  const { deps, state } = createHarness({
    selects: [[{ id: productId, status: "pending_review", storeStatus: "active" }]],
    updates: [[{ id: productId }]],
    failAuditAt: 1,
  });
  const post = await loadPost(deps);
  await assert.rejects(
    () => post(request({ targetType: "product", targetId: productId, decision: "publish" })),
    /simulated_audit_write_failure/,
  );
  assert.equal(state.transactionCount, 1);
  assert.equal(state.rolledBack, true);
  assert.equal(state.committedAudits.length, 0);
});

test("actioning a report archives the product and writes both audit records atomically", async () => {
  const reportId = "22222222-2222-4222-8222-222222222222";
  const { deps, state } = createHarness({
    selects: [
      [{ id: reportId, productId, status: "reviewing" }],
      [{ status: "published" }],
    ],
    updates: [[{ id: reportId }], [{ id: productId }]],
  });
  const post = await loadPost(deps);
  const response = await post(request({ targetType: "report", targetId: reportId, decision: "actioned" }));
  assert.equal(response.status, 200);
  assert.equal(state.transactionCount, 1);
  assert.equal(state.committedAudits.length, 2);
  assert.deepEqual(state.committedAudits.map((entry) => [entry.targetType, entry.decision, entry.previousStatus, entry.nextStatus]), [
    ["report", "actioned", "reviewing", "actioned"],
    ["product", "actioned", "published", "archived"],
  ]);
});
