import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./delivery-profile.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { parseSellerDeliveryInput } = await import(moduleUrl);

const base = {
  deliveryModes: ["seller_delivery"],
  deliveryZones: ["Dakar-Plateau"],
  feeType: "to_agree",
  feeAmountXof: null,
  estimatedDelay: null,
  instructions: null,
  isPublic: true,
};

test("seller delivery profile accepts valid public settings", () => {
  const parsed = parseSellerDeliveryInput({
    ...base,
    deliveryModes: ["seller_delivery", "pickup"],
    feeType: "fixed",
    feeAmountXof: 1200,
    estimatedDelay: "24 à 48 heures",
  });
  assert.equal(parsed.feeAmountXof, 1200);
  assert.deepEqual(parsed.deliveryModes, ["seller_delivery", "pickup"]);
});

test("seller delivery profile accepts private incomplete settings without publishing", () => {
  const parsed = parseSellerDeliveryInput({ ...base, deliveryZones: [], isPublic: false });
  assert.deepEqual(parsed.deliveryZones, []);
  assert.equal(parsed.isPublic, false);
});

test("seller delivery profile rejects fixed fees without an amount", () => {
  assert.equal(parseSellerDeliveryInput({ ...base, feeType: "fixed", feeAmountXof: null }), null);
});

test("seller delivery profile rejects public profiles without service zones", () => {
  assert.equal(parseSellerDeliveryInput({ ...base, deliveryZones: [] }), null);
});

test("seller delivery profile rejects duplicate zones and unknown delivery modes", () => {
  assert.equal(parseSellerDeliveryInput({ ...base, deliveryZones: ["Dakar", " dakar "] }), null);
  assert.equal(parseSellerDeliveryInput({ ...base, deliveryModes: ["courier"] }), null);
});
