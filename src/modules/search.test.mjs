import test from "node:test";
import assert from "node:assert/strict";
import { getSearchSuggestions, normalizeSearchHistory } from "./search.ts";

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
});

test("limite la longueur et le nombre d'éléments de l'historique", () => {
  const result = normalizeSearchHistory(["A".repeat(100), "Baskets", "Bijoux", "Sacs"], 2);
  assert.equal(result.length, 2);
  assert.equal(result[0].length, 80);
});
