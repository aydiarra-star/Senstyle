import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

async function compile(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  return ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}
const collectionUrl = `data:text/javascript;base64,${Buffer.from(await compile("./collection.ts")).toString("base64")}`;
const searchSource = (await compile("./search.ts")).replace(
  'from "./collection"',
  `from "${collectionUrl}"`,
);
const moduleUrl = `data:text/javascript;base64,${Buffer.from(searchSource).toString("base64")}`;
const { getSearchSuggestions, normalizeSearchHistory } = await import(moduleUrl);

test("propose des catégories et tags existants sans inventer de produits", () => {
  const suggestions = getSearchSuggestions("baskets");
  assert.ok(suggestions.some((item) => item.label === "Baskets" && item.category === "Chaussures"));
  assert.ok(getSearchSuggestions("bÉBÉ").some((item) => item.category === "Bébé"));
});

test("normalise les accents et limite les suggestions", () => {
  assert.ok(getSearchSuggestions("bijoux").some((item) => item.label === "Bijoux"));
  assert.equal(getSearchSuggestions("s", 3).length, 0);
  assert.ok(getSearchSuggestions("robe", 1).length <= 1);
});

test("rejette les historiques invalides, les doublons et les requêtes trop courtes", () => {
  assert.deepEqual(normalizeSearchHistory(["Robes", " robes ", "", 42, "Sacs", "SACS"]), ["Robes", "Sacs"]);
  assert.deepEqual(normalizeSearchHistory(null), []);
  assert.deepEqual(normalizeSearchHistory(["a"]), []);
  assert.deepEqual(normalizeSearchHistory(["Robes", "Sacs"], 0), []);
  assert.deepEqual(normalizeSearchHistory(["Robes", "Sacs"], -1), []);
  assert.deepEqual(normalizeSearchHistory(["Robes", "Sacs"], 1.5), []);
});

test("limite la longueur et le nombre d'éléments de l'historique", () => {
  const result = normalizeSearchHistory(["A".repeat(100), "Baskets", "Bijoux", "Sacs"], 2);
  assert.equal(result.length, 2);
  assert.equal(result[0].length, 80);
});


test("propose les nouveaux univers traditionnels et beauté", () => {
  assert.ok(getSearchSuggestions("bazin").some((item) => item.category === "Tenues traditionnelles"));
  assert.ok(getSearchSuggestions("maquillage").some((item) => item.category === "Beauté"));
});
