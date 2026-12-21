import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./public-catalog.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { parsePublicCatalogQuery, isSafePublicMediaUrl, isValidPublicSlug } = await import(moduleUrl);

test("public catalogue query uses safe defaults and trims the search", () => {
  assert.deepEqual(parsePublicCatalogQuery(new URL("https://senstyle.test/api/v1/catalogue?q=%20Boubou%20")), {
    value: { query: "Boubou", category: "", page: 1, limit: 24 },
    issues: [],
  });
});

test("category slugs and bounded pagination are accepted", () => {
  assert.deepEqual(parsePublicCatalogQuery(new URL("https://senstyle.test/?category=chaussures&page=3&limit=12")), {
    value: { query: "", category: "chaussures", page: 3, limit: 12 },
    issues: [],
  });
});

test("oversized search and malformed category are rejected", () => {
  const url = new URL("https://senstyle.test/");
  url.searchParams.set("q", "x".repeat(81));
  url.searchParams.set("category", "../private");
  assert.deepEqual(parsePublicCatalogQuery(url), {
    value: null,
    issues: ["query_too_long", "category_invalid"],
  });
});

test("invalid and unbounded pagination are rejected", () => {
  for (const [page, limit, expected] of [
    ["0", "24", ["page_invalid"]],
    ["10001", "24", ["page_invalid"]],
    ["1.5", "24", ["page_invalid"]],
    ["1", "0", ["limit_invalid"]],
    ["1", "51", ["limit_invalid"]],
    ["1", "Infinity", ["limit_invalid"]],
  ]) {
    const url = new URL("https://senstyle.test/");
    url.searchParams.set("page", page);
    url.searchParams.set("limit", limit);
    assert.deepEqual(parsePublicCatalogQuery(url).issues, expected);
  }
});

test("empty optional filters are valid", () => {
  assert.deepEqual(parsePublicCatalogQuery(new URL("https://senstyle.test/?q=&category=")), {
    value: { query: "", category: "", page: 1, limit: 24 },
    issues: [],
  });
});

test("public product media accepts only credential-free HTTPS URLs", () => {
  assert.equal(isSafePublicMediaUrl("https://cdn.example.sn/product.jpg"), true);
  assert.equal(isSafePublicMediaUrl("http://cdn.example.sn/product.jpg"), false);
  assert.equal(isSafePublicMediaUrl("/product.jpg"), false);
  assert.equal(isSafePublicMediaUrl("javascript:alert(1)"), false);
  assert.equal(isSafePublicMediaUrl("data:image/svg+xml,unsafe"), false);
  assert.equal(isSafePublicMediaUrl("https://user:pass@cdn.example.sn/a.jpg"), false);
});

test("public product route slugs accept normalized identifiers only", () => {
  assert.equal(isValidPublicSlug("atelier-nd ar"), false);
  assert.equal(isValidPublicSlug("atelier-ndar"), true);
  assert.equal(isValidPublicSlug("Boubou-2027"), true);
  assert.equal(isValidPublicSlug("../private"), false);
  assert.equal(isValidPublicSlug(""), false);
  assert.equal(isValidPublicSlug("x".repeat(181)), false);
});


test("public variant serializer exposes availability but never SKU or exact stock", async () => {
  const { serializePublicVariant } = await import(moduleUrl);
  const serialized = serializePublicVariant({
    id: "variant-1",
    sku: "INTERNAL-SECRET-SKU",
    label: "Taille M",
    priceXof: 12500,
    compareAtPriceXof: 15000,
    stockOnHand: 8,
    reservedStock: 3,
  });
  assert.deepEqual(serialized, {
    id: "variant-1",
    label: "Taille M",
    priceXof: 12500,
    compareAtPriceXof: 15000,
    inStock: true,
  });
  assert.equal("sku" in serialized, false);
  assert.equal("stockOnHand" in serialized, false);
  assert.equal("reservedStock" in serialized, false);
});

test("public variant serializer reports unavailable when all stock is reserved", async () => {
  const { serializePublicVariant } = await import(moduleUrl);
  assert.equal(serializePublicVariant({
    id: "variant-2",
    label: null,
    priceXof: 9000,
    compareAtPriceXof: null,
    stockOnHand: 4,
    reservedStock: 4,
  }).inStock, false);
});

test("public media serializer drops non-HTTPS and credential-bearing URLs", async () => {
  const { serializePublicMedia } = await import(moduleUrl);
  assert.deepEqual(serializePublicMedia({
    url: "https://cdn.senstyle.sn/item.webp",
    altText: "Boubou bleu",
    sortOrder: 0,
  }), {
    url: "https://cdn.senstyle.sn/item.webp",
    altText: "Boubou bleu",
    sortOrder: 0,
  });
  assert.equal(serializePublicMedia({
    url: "http://cdn.senstyle.sn/item.webp",
    altText: "Image HTTP",
    sortOrder: 1,
  }), null);
  assert.equal(serializePublicMedia({
    url: "https://user:secret@cdn.senstyle.sn/item.webp",
    altText: "Image avec identifiants",
    sortOrder: 2,
  }), null);
});
