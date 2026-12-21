import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./cart.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { addCartLine, cartLineKey, getCartDisplayTotal, groupCartByStore, removeCartLine, setCartLineQuantity, validateCartLine, MAX_CART_QUANTITY } = await import(moduleUrl);

const dress = { productId: "product-1", productSlug: "robe-bazin", productTitle: "Robe en bazin", storeId: "store-1", storeName: "Atelier Ndar", variantId: "variant-blue-m", variantLabel: "Bleu / M", unitPriceXof: 25000, quantity: 2 };
const shoes = { ...dress, productId: "product-2", productSlug: "sandales-cuir", productTitle: "Sandales en cuir", variantId: "variant-40", variantLabel: "Pointure 40", unitPriceXof: 18000, quantity: 1, storeId: "store-2", storeName: "Dakar Cuir" };

test("a valid cart line uses whole positive XOF and bounded quantity", () => {
  assert.deepEqual(validateCartLine(dress), []);
  assert.ok(validateCartLine({ ...dress, unitPriceXof: 12.5 }).includes("price_invalid"));
  assert.ok(validateCartLine({ ...dress, quantity: MAX_CART_QUANTITY + 1 }).includes("quantity_invalid"));
  assert.ok(validateCartLine({ ...dress, productSlug: "../admin" }).includes("product_slug_invalid"));
  assert.ok(validateCartLine(null).length > 0);
});
test("cart identity is the product and selected variant", () => { assert.equal(cartLineKey(dress), "product-1:variant-blue-m"); assert.notEqual(cartLineKey(dress), cartLineKey(shoes)); });
test("adding the same variant merges quantities without exceeding the cap", () => {
  const once = addCartLine([], dress), twice = addCartLine(once, { ...dress, quantity: 3 });
  assert.equal(twice.length, 1); assert.equal(twice[0].quantity, 5);
  assert.equal(addCartLine(twice, { ...dress, quantity: 100 })[0].quantity, 5);
  assert.equal(addCartLine(twice, { ...dress, quantity: 94 })[0].quantity, MAX_CART_QUANTITY);
});
test("invalid incoming lines are ignored without corrupting existing cart", () => { assert.deepEqual(addCartLine([dress], { ...shoes, unitPriceXof: -1 }), [dress]); });
test("quantity updates remove zero and reject invalid values", () => {
  assert.equal(setCartLineQuantity([dress], dress.productId, dress.variantId, 4)[0].quantity, 4);
  assert.deepEqual(setCartLineQuantity([dress], dress.productId, dress.variantId, -2), [dress]);
  assert.deepEqual(setCartLineQuantity([dress], dress.productId, dress.variantId, 0), []);
});
test("remove only deletes the exact product variant", () => { assert.deepEqual(removeCartLine([dress, shoes], dress.productId, dress.variantId), [shoes]); });
test("multi-vendor cart is grouped and totals use integer XOF arithmetic", () => {
  assert.deepEqual(groupCartByStore([dress, shoes]).map((group) => group.subtotalXof), [50000, 18000]);
  assert.equal(getCartDisplayTotal([dress, shoes]), 68000);
});
test("display grouping ignores malformed and unsafe line totals", () => {
  const groups = groupCartByStore([dress, { ...shoes, unitPriceXof: Number.MAX_SAFE_INTEGER, quantity: 2 }]);
  assert.equal(groups.length, 1); assert.equal(getCartDisplayTotal([dress]), 50000);
});
test("aggregate total refuses unsafe precision across separate stores", () => {
  const expensiveA = { ...dress, unitPriceXof: Math.floor(Number.MAX_SAFE_INTEGER / 2), quantity: 1 };
  const expensiveB = { ...shoes, unitPriceXof: Math.floor(Number.MAX_SAFE_INTEGER / 2), quantity: 1 };
  assert.equal(groupCartByStore([expensiveA, expensiveB]).length, 2);
  assert.equal(getCartDisplayTotal([expensiveA, expensiveB]), null);
});
