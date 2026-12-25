export type StoreStatus = "pending_review" | "active" | "suspended";
export type ProductStatus = "draft" | "pending_review" | "published" | "paused" | "archived";

export type CatalogVariant = {
  sku: string;
  priceXof: number;
  compareAtPriceXof?: number;
  stockOnHand: number;
  reservedStock: number;
  active: boolean;
};

export type ProductPublicationCandidate = {
  storeStatus: StoreStatus;
  title: string;
  description: string;
  categoryId: string;
  mediaCount: number;
  variants: CatalogVariant[];
};

export type PublicationIssue =
  | "store_not_active"
  | "title_missing"
  | "description_missing"
  | "category_missing"
  | "media_missing"
  | "variant_missing"
  | "sku_missing"
  | "sku_duplicate"
  | "price_invalid"
  | "compare_price_invalid"
  | "stock_invalid";

const isNonNegativeInteger = (value: number) =>
  Number.isSafeInteger(value) && value >= 0;

/** XOF is represented as whole CFA francs: decimal amounts are rejected. */
export function isValidXofAmount(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}

/** Reserved units are not sellable; invalid inventory never becomes negative. */
export function getAvailableStock(variant: Pick<CatalogVariant, "stockOnHand" | "reservedStock">): number | null {
  if (
    !isNonNegativeInteger(variant.stockOnHand) ||
    !isNonNegativeInteger(variant.reservedStock) ||
    variant.reservedStock > variant.stockOnHand
  ) return null;
  return variant.stockOnHand - variant.reservedStock;
}

/**
 * Domain-only publication gate. It does not publish or mutate a product;
 * callers must enforce the same rules server-side before changing status.
 */
export function validateProductForPublication(
  candidate: ProductPublicationCandidate,
): PublicationIssue[] {
  const issues: PublicationIssue[] = [];
  if (candidate.storeStatus !== "active") issues.push("store_not_active");
  if (!candidate.title.trim()) issues.push("title_missing");
  if (!candidate.description.trim()) issues.push("description_missing");
  if (!candidate.categoryId.trim()) issues.push("category_missing");
  if (!Number.isSafeInteger(candidate.mediaCount) || candidate.mediaCount < 1) {
    issues.push("media_missing");
  }
  const variants = candidate.variants.filter((variant) => variant.active);
  if (!variants.length) issues.push("variant_missing");

  const seenSkus = new Set<string>();
  for (const variant of variants) {
    const sku = variant.sku.trim().toLocaleLowerCase("en");
    if (!sku) issues.push("sku_missing");
    else if (seenSkus.has(sku)) issues.push("sku_duplicate");
    else seenSkus.add(sku);

    if (!isValidXofAmount(variant.priceXof)) issues.push("price_invalid");
    if (
      variant.compareAtPriceXof !== undefined &&
      (!isValidXofAmount(variant.compareAtPriceXof) ||
        variant.compareAtPriceXof <= variant.priceXof)
    ) issues.push("compare_price_invalid");
    if (getAvailableStock(variant) === null) issues.push("stock_invalid");
  }
  return [...new Set(issues)];
}

/** A store is manageable only by the authenticated subject loaded server-side. */
export function canManageStore(
  authenticatedSubject: string | null | undefined,
  storeOwnerSubject: string,
): boolean {
  return typeof authenticatedSubject === "string" &&
    authenticatedSubject.length > 0 &&
    authenticatedSubject === storeOwnerSubject;
}

/** Public catalogue queries must enforce both publication and store approval. */
export function isProductPubliclyVisible(
  status: ProductStatus,
  owningStoreStatus: StoreStatus,
): boolean {
  return status === "published" && owningStoreStatus === "active";
}
