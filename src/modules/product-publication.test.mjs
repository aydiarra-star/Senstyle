import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./product-publication.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { getInitialProductStatus } = await import(moduleUrl);

test("products from approved stores still require explicit moderation", () => {
  assert.equal(getInitialProductStatus("active"), "pending_review");
});

test("products from stores awaiting review remain pending", () => {
  assert.equal(getInitialProductStatus("pending_review"), "pending_review");
});

test("the helper never grants publication to a suspended store", () => {
  assert.equal(getInitialProductStatus("suspended"), "pending_review");
});
