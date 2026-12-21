import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./seller-onboarding.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { validateSellerApplication, canTransitionSellerApplication, getSellerApplicationTransitions } = await import(moduleUrl);

const regions = ["Dakar", "Thiès", "Saint-Louis"];
const validApplication = {
  storeName: "Atelier Ndar",
  contactName: "Awa Ndiaye",
  email: "awa@example.sn",
  region: "Dakar",
  consent: true,
};

test("a complete seller application passes validation", () => {
  assert.deepEqual(validateSellerApplication(validApplication, regions), []);
});

test("required fields, invalid email, region and consent are rejected together", () => {
  assert.deepEqual(validateSellerApplication({
    storeName: " ",
    contactName: "",
    email: "not-an-email",
    region: "Atlantis",
    consent: false,
  }, regions), [
    "store_name_required",
    "contact_name_required",
    "email_invalid",
    "region_invalid",
    "consent_required",
  ]);
});

test("names with control or markup characters and excessive lengths are rejected", () => {
  assert.deepEqual(validateSellerApplication({
    ...validApplication,
    storeName: "<script>alert(1)</script>",
    contactName: "A".repeat(121),
  }, regions), ["store_name_too_long", "contact_name_too_long"]);
});

test("email is trimmed and capped at the address standard maximum", () => {
  assert.deepEqual(validateSellerApplication({
    ...validApplication,
    email: ` ${"a".repeat(245)}@x.io `,
  }, regions), ["email_invalid"]);
  assert.deepEqual(validateSellerApplication({
    ...validApplication,
    email: "  awa@example.sn  ",
  }, regions), []);
});

test("the workflow allows only explicitly defined moderation transitions", () => {
  assert.equal(canTransitionSellerApplication("draft", "submitted"), true);
  assert.equal(canTransitionSellerApplication("submitted", "under_review"), true);
  assert.equal(canTransitionSellerApplication("under_review", "approved"), true);
  assert.equal(canTransitionSellerApplication("under_review", "needs_information"), true);
  assert.equal(canTransitionSellerApplication("needs_information", "submitted"), true);
  assert.equal(canTransitionSellerApplication("draft", "approved"), false);
  assert.equal(canTransitionSellerApplication("submitted", "approved"), false);
  assert.equal(canTransitionSellerApplication("approved", "rejected"), false);
  assert.equal(canTransitionSellerApplication("rejected", "submitted"), false);
});

test("approved and rejected applications are terminal states", () => {
  assert.deepEqual(getSellerApplicationTransitions("approved"), []);
  assert.deepEqual(getSellerApplicationTransitions("rejected"), []);
  assert.deepEqual(getSellerApplicationTransitions("under_review"), [
    "needs_information", "approved", "rejected",
  ]);
});
