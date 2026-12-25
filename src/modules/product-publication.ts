export type InitialStoreStatus = "pending_review" | "active" | "suspended";

/** Every seller-created product starts in moderation, even in an approved store. */
export function getInitialProductStatus(_storeStatus: InitialStoreStatus): "pending_review" {
  return "pending_review";
}
