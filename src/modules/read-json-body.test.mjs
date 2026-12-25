import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./read-json-body.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { readJsonBody } = await import(moduleUrl);

test("bounded JSON reader parses valid request bodies", async () => {
  const request = new Request("https://senstyle.test/api", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ targetType: "product", decision: "publish" }),
  });
  const result = await readJsonBody(request, 2048);
  assert.deepEqual(result, { ok: true, value: { targetType: "product", decision: "publish" } });
});

test("bounded JSON reader rejects oversized bodies without Content-Length", async () => {
  const request = new Request("https://senstyle.test/api", {
    method: "POST",
    body: JSON.stringify({ details: "x".repeat(4096) }),
  });
  assert.deepEqual(await readJsonBody(request, 2048), { ok: false, error: "body_too_large" });
});

test("bounded JSON reader rejects malformed and empty bodies", async () => {
  const malformed = new Request("https://senstyle.test/api", { method: "POST", body: "{" });
  const empty = new Request("https://senstyle.test/api", { method: "POST" });
  assert.deepEqual(await readJsonBody(malformed, 2048), { ok: false, error: "invalid_body" });
  assert.deepEqual(await readJsonBody(empty, 2048), { ok: false, error: "invalid_body" });
});
