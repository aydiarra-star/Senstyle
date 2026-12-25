import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./catalogue-view.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { parsePublicCataloguePage, getStartingPrice, formatXof } = await import(moduleUrl);

const validItem = {
  id: "product-1",
  title: "Boubou indigo",
  slug: "boubou-indigo",
  description: "Création textile",
  store: { name: "Atelier Dakar", slug: "atelier-dakar" },
  category: { name: "Femme", slug: "femme" },
  variants: [
    { id: "v1", label: "M", priceXof: 25000, compareAtPriceXof: 30000, inStock: true },
    { id: "v2", label: "L", priceXof: 27000, compareAtPriceXof: null, inStock: false },
  ],
  media: [{ url: "https://cdn.example.sn/boubou.webp", altText: "Boubou indigo", sortOrder: 0 }],
};

test("catalogue page parser accepts a valid public API response", () => {
  const page = parsePublicCataloguePage({ ok: true, items: [validItem], page: 1, limit: 8, hasMore: false });
  assert.equal(page.items[0].title, "Boubou indigo");
  assert.equal(page.items[0].variants.length, 2);
});

test("catalogue page parser accepts a published seller delivery profile", () => {
  const item = { ...validItem, delivery: {
    deliveryModes: ["seller_delivery", "pickup"],
    deliveryZones: ["Dakar-Plateau", "Médina"],
    feeType: "fixed",
    feeAmountXof: 1500,
    estimatedDelay: "24 à 48 heures",
    instructions: "Confirmer la disponibilité avec la boutique.",
  } };
  const page = parsePublicCataloguePage({ ok: true, items: [item], page: 1, limit: 8, hasMore: false });
  assert.equal(page.items[0].delivery.feeAmountXof, 1500);
  assert.deepEqual(page.items[0].delivery.deliveryZones, ["Dakar-Plateau", "Médina"]);
});

test("catalogue page parser rejects inconsistent delivery fee data", () => {
  const fixedWithoutAmount = { ...validItem, delivery: {
    deliveryModes: ["seller_delivery"], deliveryZones: ["Dakar"],
    feeType: "fixed", feeAmountXof: null, estimatedDelay: null, instructions: null,
  } };
  assert.equal(parsePublicCataloguePage({ ok: true, items: [fixedWithoutAmount], page: 1, limit: 8, hasMore: false }), null);
  const unknownMode = { ...validItem, delivery: {
    deliveryModes: ["courier"], deliveryZones: ["Dakar"],
    feeType: "to_agree", feeAmountXof: null, estimatedDelay: null, instructions: null,
  } };
  assert.equal(parsePublicCataloguePage({ ok: true, items: [unknownMode], page: 1, limit: 8, hasMore: false }), null);
});

test("catalogue page parser rejects malformed data and unsafe media URLs", () => {
  assert.equal(parsePublicCataloguePage({ ok: true, items: [null], page: 1, limit: 8, hasMore: false }), null);
  const unsafe = { ...validItem, media: [{ url: "javascript:alert(1)", altText: "x", sortOrder: 0 }] };
  assert.equal(parsePublicCataloguePage({ ok: true, items: [unsafe], page: 1, limit: 8, hasMore: false }), null);
});

test("catalogue page parser rejects invalid prices and incomplete response metadata", () => {
  const invalid = { ...validItem, variants: [{ id: "v1", label: null, priceXof: -10, compareAtPriceXof: null, inStock: true }] };
  assert.equal(parsePublicCataloguePage({ ok: true, items: [invalid], page: 1, limit: 8, hasMore: false }), null);
  assert.equal(parsePublicCataloguePage({ ok: true, items: [], page: 1, limit: 8 }), null);
});

test("starting price ignores unavailable variants", () => {
  assert.equal(getStartingPrice(validItem.variants), 25000);
  assert.equal(getStartingPrice([{ id: "v", label: null, priceXof: 5000, compareAtPriceXof: null, inStock: false }]), null);
});

test("XOF formatting rejects unsafe values and formats integer FCFA", () => {
  assert.match(formatXof(12500), /12.?500 FCFA/);
  assert.equal(formatXof(0), "Prix indisponible");
  assert.equal(formatXof(Number.MAX_SAFE_INTEGER + 1), "Prix indisponible");
});
