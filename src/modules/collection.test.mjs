import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import ts from "typescript";

const source = await readFile(new URL("./collection.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const moduleUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { search } = await import(moduleUrl);
const allCategories = [0, 1, 2, 3, 4, 5, 6, 7];

test("normalise les accents et les catégories", () => {
  assert.deepEqual(search("vêtements femme"), [0]);
  assert.deepEqual(search("vêtements homme"), [1]);
  assert.deepEqual(search("bébé"), [3]);
});

test("reconnaît les singuliers et pluriels", () => {
  for (const query of ["sac", "sacs", "bijou", "bijoux", "lunette", "lunettes"]) {
    assert.deepEqual(search(query), [4], query);
  }
  for (const query of ["chaussure", "chaussures", "basket", "baskets", "sneaker", "sneakers"]) {
    assert.deepEqual(search(query), [5], query);
  }
});

test("reconnaît les synonymes et les recherches combinées", () => {
  assert.deepEqual(search("habits homme"), [1]);
  assert.deepEqual(search("mode homme"), [1]);
  assert.deepEqual(search("mode femme"), [0]);
});

test("les termes généraux seuls affichent tous les univers", () => {
  for (const query of ["", "mode", "shopping", "collection", "vêtement"]) {
    assert.deepEqual(search(query), allCategories, query);
  }
});

test("un terme général combiné conserve le filtre demandé", () => {
  assert.deepEqual(search("shopping homme"), [1]);
  assert.deepEqual(search("collection femme"), [0]);
});


test("reconnaît les univers tenues traditionnelles et beauté", () => {
  assert.deepEqual(search("tenues traditionnelles"), [6]);
  assert.deepEqual(search("bazin"), [6]);
  assert.deepEqual(search("kaftan"), [6]);
  assert.deepEqual(search("beauté"), [7]);
  assert.deepEqual(search("maquillage"), [7]);
  assert.deepEqual(search("parfum"), [7]);
});


test("la navigation et le menu couvrent les huit univers", async () => {
  const navigationSource = await readFile(new URL("./storefront-navigation.ts", import.meta.url), "utf8");
  const navigationModule = ts.transpileModule(navigationSource, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const { navigationCategoryIds, menuCategoryIds } = await import(
    `data:text/javascript;base64,${Buffer.from(navigationModule).toString("base64")}`
  );
  assert.deepEqual([...navigationCategoryIds].sort(), allCategories);
  assert.deepEqual([...menuCategoryIds].sort(), allCategories);
});
