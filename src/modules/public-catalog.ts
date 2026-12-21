export type PublicCatalogQuery = {
  query: string;
  category: string;
  page: number;
  limit: number;
};

export type PublicCatalogQueryIssue =
  | "query_too_long"
  | "category_invalid"
  | "page_invalid"
  | "limit_invalid";

export function parsePublicCatalogQuery(url: URL):
  | { value: PublicCatalogQuery; issues: [] }
  | { value: null; issues: PublicCatalogQueryIssue[] } {
  const issues: PublicCatalogQueryIssue[] = [];
  const query = (url.searchParams.get("q") ?? "").trim();
  const category = (url.searchParams.get("category") ?? "").trim();
  const rawPage = url.searchParams.get("page");
  const rawLimit = url.searchParams.get("limit");
  const page = rawPage === null ? 1 : Number(rawPage);
  const limit = rawLimit === null ? 24 : Number(rawLimit);

  if (query.length > 80) issues.push("query_too_long");
  if (category && (!/^[a-z0-9][a-z0-9_-]{0,63}$/i.test(category))) {
    issues.push("category_invalid");
  }
  if (!Number.isSafeInteger(page) || page < 1 || page > 10000) {
    issues.push("page_invalid");
  }
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 50) {
    issues.push("limit_invalid");
  }

  if (issues.length) return { value: null, issues };
  return { value: { query, category, page, limit }, issues: [] };
}

/** Public product media must use an absolute HTTPS URL without embedded credentials. */
export function isSafePublicMediaUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}

/** Slugs are route identifiers, not arbitrary paths or user-provided SQL fragments. */
export function isValidPublicSlug(value: string): boolean {
  return /^[a-z0-9][a-z0-9-]{0,179}$/i.test(value);
}

export type PublicVariantRecord = {
  id: string;
  label: string | null;
  priceXof: number;
  compareAtPriceXof: number | null;
  stockOnHand: number;
  reservedStock: number;
};

/** Whitelist serializer: internal SKU and exact inventory never leave the API. */
export function serializePublicVariant(variant: PublicVariantRecord) {
  return {
    id: variant.id,
    label: variant.label,
    priceXof: variant.priceXof,
    compareAtPriceXof: variant.compareAtPriceXof,
    inStock: variant.stockOnHand > variant.reservedStock,
  };
}

export type PublicMediaRecord = {
  url: string;
  altText: string;
  sortOrder: number;
};

/** Unsafe media URLs are omitted rather than passed to clients. */
export function serializePublicMedia(media: PublicMediaRecord) {
  if (!isSafePublicMediaUrl(media.url)) return null;
  return { url: media.url, altText: media.altText, sortOrder: media.sortOrder };
}
