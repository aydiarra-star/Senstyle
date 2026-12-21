import "dotenv/config";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, pool } from "@/db";
import { registrations } from "@/db/schema";
import { parseRegistration, regions } from "@/modules/pilot";
import { search } from "@/modules/collection";
const data = {
  role: "client",
  email: `qa-${randomUUID()}@example.invalid`,
  region: "Dakar",
  consent: true,
};
const url = "http://localhost:3000/api/v1/pilote";
const post = (item: unknown) =>
  fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(item),
  });
after(async () => {
  await pool.end();
});
test("régions et normalisation", () => {
  assert.equal(new Set(regions).size, 14);
  assert.equal(
    parseRegistration({ ...data, email: data.email.toUpperCase() })?.email,
    data.email,
  );
});
test("consentement, profil et coordonnées obligatoires", () => {
  for (const invalid of [
    { role: "admin" },
    { region: "Paris" },
    { role: "vendeur" },
    { email: "x" },
    { consent: false },
    { consent: "true" },
  ])
    assert.equal(parseRegistration({ ...data, ...invalid }), null);
});
test("candidature avec boutique", () => {
  assert.equal(
    parseRegistration({ ...data, role: "vendeur", shop: "  Test QA " })?.shop,
    "Test QA",
  );
});
test("recherche et accents", () => {
  assert.deepEqual(search("bebe"), [3]);
  assert.deepEqual(search("robes femme"), [0]);
  assert.deepEqual(search("Je cherche des baskets blanches pour homme"), [5]);
  assert.deepEqual(search("xyz"), []);
});
test("API sans lecture publique", async () => {
  assert.equal((await fetch(url)).status, 405);
});
test("API refuse charge excessive et consentement manquant", async () => {
  assert.equal((await post("x".repeat(3000))).status, 413);
  assert.equal((await post({ ...data, consent: false })).status, 422);
});
test("API deux envois concurrents, une seule inscription", async () => {
  const condition = eq(registrations.email, data.email);
  try {
    const responses = await Promise.all([post(data), post(data)]);
    assert.deepEqual(
      responses.map((r) => r.status),
      [202, 202],
    );
    const saved = await db.select().from(registrations).where(condition);
    assert.equal(saved.length, 1);
    assert.equal(saved[0].notice, "pilote-v1");
  } finally {
    await db.delete(registrations).where(condition);
  }
});
