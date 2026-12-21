import { categories } from "./collection";

export type SearchSuggestion = {
  label: string;
  category: string;
  categoryIndex: number;
};

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("fr")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/s\b/g, "");
}

/** Suggestions are derived only from the editorial categories already in the app. */
export function getSearchSuggestions(query: string, limit = 6): SearchSuggestion[] {
  const needle = normalize(query);
  if (needle.length < 2 || !Number.isInteger(limit) || limit < 1) return [];

  const results: SearchSuggestion[] = [];
  const seen = new Set<string>();
  categories.forEach((category, categoryIndex) => {
    const labels = [category.name, ...category.tags];
    labels.forEach((label) => {
      const key = normalize(label);
      if (!key || seen.has(key)) return;
      if (key.includes(needle) || needle.includes(key)) {
        seen.add(key);
        results.push({ label, category: category.name, categoryIndex });
      }
    });
  });
  return results
    .sort((a, b) => {
      const aExact = normalize(a.label) === needle ? 0 : 1;
      const bExact = normalize(b.label) === needle ? 0 : 1;
      return aExact - bExact || a.label.localeCompare(b.label, "fr");
    })
    .slice(0, limit);
}

export function normalizeSearchHistory(value: unknown, limit = 6): string[] {
  if (!Array.isArray(value) || !Number.isInteger(limit) || limit < 1) return [];
  const unique = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const query = item.trim().replace(/\s+/g, " ").slice(0, 80);
    if (query.length < 2) continue;
    const key = normalize(query);
    if (!key || unique.has(key)) continue;
    unique.add(key);
    if (unique.size >= limit) break;
  }
  return [...unique].map((key) => {
    const match = value.find((item) => typeof item === "string" && normalize(item) === key);
    return typeof match === "string" ? match.trim().replace(/\s+/g, " ").slice(0, 80) : key;
  });
}
