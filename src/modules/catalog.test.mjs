import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./catalog.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { getAvailableStock, isValidXofAmount, validateProductForPublication } = await import(moduleUrl);

const validCandidate = {
  storeStatus: "active",
  title: "Boubou en coton",
  description: "Description fournie par le vendeur.",
  categoryId: "traditional",
  mediaCount: 2,
  variants: [{
    sku: "BB-001",
    priceXof: 25000,
    compareAtPriceXof: 30000,
    stockOnHand: 8,
    reservedStock: 3,
    active: true,
  }],
};

test("XOF accepts only positive whole CFA amounts", () => {
  assert.equal(isValidXofAmount(25000), true);
  assert.equal(isValidXofAmount(0), false);
  assert.equal(isValidXofAmount(-1), false);
  assert.equal(isValidXofAmount(99.5), false);
  assert.equal(isValidXofAmount(Number.MAX_SAFE_INTEGER + 1), false);
});

test("available stock excludes reservations and rejects inconsistent inventory", () => {
  assert.equal(getAvailableStock({ stockOnHand: 8, reservedStock: 3 }), 5);
  assert.equal(getAvailableStock({ stockOnHand: 0, reservedStock: 0 }), 0);
  assert.equal(getAvailableStock({ stockOnHand: 2, reservedStock: 3 }), null);
  assert.equal(getAvailableStock({ stockOnHand: -1, reservedStock: 0 }), null);
  assert.equal(getAvailableStock({ stockOnHand: 2.5, reservedStock: 0 }), null);
});

test("a complete candidate from an active store passes publication checks", () => {
  assert.deepEqual(validateProductForPublication(validCandidate), []);
});

test("publication is blocked when store, content, media or variants are incomplete", () => {
  const issues = validateProductForPublication({
    ...validCandidate,
    storeStatus: "pending_review",
    title: " ",
    description: "",
    categoryId: "",
    mediaCount: 0,
    variants: [],
  });
  assert.deepEqual(issues, [
    "store_not_active",
    "title_missing",
    "description_missing",
    "category_missing",
    "media_missing",
    "variant_missing",
  ]);
});

test("invalid prices, duplicate SKUs and inconsistent stock are rejected", () => {
  const issues = validateProductForPublication({
    ...validCandidate,
    variants: [
      { ...validCandidate.variants[0], priceXof: 0, compareAtPriceXof: 20000, reservedStock: 9 },
      { ...validCandidate.variants[0], sku: "bb-001", compareAtPriceXof: 25000 },
    ],
  });
  assert.deepEqual(issues, [
    "price_invalid",
    "stock_invalid",
    "sku_duplicate",
    "compare_price_invalid",
  ]);
});

test("inactive variants do not satisfy publication requirements", () => {
  const issues = validateProductForPublication({
    ...validCandidate,
    variants: [{ ...validCandidate.variants[0], active: false }],
  });
  assert.deepEqual(issues, ["variant_missing"]);
});

test("store management requires an exact authenticated owner subject", () => {
  const { canManageStore } = await import(moduleUrl);
  assert.equal(canManageStore("auth0|seller-1", "auth0|seller-1"), true);
  assert.equal(canManageStore("auth0|seller-2", "auth0|seller-1"), false);
  assert.equal(canManageStore("", "auth0|seller-1"), false);
  assert.equal(canManageStore(null, "auth0|seller-1"), false);
});

test("public catalogue visibility requires both active store and published product", () => {
  const { isProductPubliclyVisible } = await import(moduleUrl);
  assert.equal(isProductPubliclyVisible("published", "active"), true);
  assert.equal(isProductPubliclyVisible("published", "pending_review"), false);
  assert.equal(isProductPubliclyVisible("draft", "active"), false);
  assert.equal(isProductPubliclyVisible("paused", "active"), false);
});
