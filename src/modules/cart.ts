/**
 * Browser cart domain helpers.
 *
 * Prices are display snapshots only. Checkout must reload product, variant,
 * price and stock from the database before creating an order or payment.
 */
export const MAX_CART_QUANTITY = 99;

export type CartLine = {
  productId: string;
  productSlug: string;
  productTitle: string;
  storeId: string;
  storeName: string;
  variantId: string;
  variantLabel: string;
  unitPriceXof: number;
  quantity: number;
};

export type CartIssue =
  | "product_id_invalid"
  | "product_slug_invalid"
  | "product_title_invalid"
  | "store_id_invalid"
  | "store_name_invalid"
  | "variant_id_invalid"
  | "variant_label_invalid"
  | "price_invalid"
  | "quantity_invalid";

export type CartStoreGroup = {
  storeId: string;
  storeName: string;
  lines: CartLine[];
  subtotalXof: number;
};

const nonEmpty = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

export function validateCartLine(value: unknown): CartIssue[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return ["product_id_invalid"];
  }
  const line = value as Partial<CartLine>;
  const issues: CartIssue[] = [];
  if (!nonEmpty(line.productId) || line.productId.length > 64) issues.push("product_id_invalid");
  if (!nonEmpty(line.productSlug) || !/^[a-z0-9][a-z0-9-]{0,179}$/.test(line.productSlug)) issues.push("product_slug_invalid");
  if (!nonEmpty(line.productTitle) || line.productTitle.length > 180) issues.push("product_title_invalid");
  if (!nonEmpty(line.storeId) || line.storeId.length > 64) issues.push("store_id_invalid");
  if (!nonEmpty(line.storeName) || line.storeName.length > 120) issues.push("store_name_invalid");
  if (!nonEmpty(line.variantId) || line.variantId.length > 64) issues.push("variant_id_invalid");
  if (typeof line.variantLabel !== "string" || line.variantLabel.length > 120) issues.push("variant_label_invalid");
  if (!Number.isSafeInteger(line.unitPriceXof) || (line.unitPriceXof ?? 0) <= 0) issues.push("price_invalid");
  if (!Number.isSafeInteger(line.quantity) || (line.quantity ?? 0) < 1 || (line.quantity ?? 0) > MAX_CART_QUANTITY) issues.push("quantity_invalid");
  return issues;
}

export function cartLineKey(line: Pick<CartLine, "productId" | "variantId">): string {
  return `${line.productId}:${line.variantId}`;
}

export function addCartLine(lines: readonly CartLine[], incoming: CartLine): CartLine[] {
  if (validateCartLine(incoming).length) return [...lines];
  const key = cartLineKey(incoming);
  const index = lines.findIndex((line) => cartLineKey(line) === key);
  if (index < 0) return [...lines, { ...incoming }];
  const current = lines[index];
  const next = [...lines];
  next[index] = {
    ...current,
    quantity: Math.min(MAX_CART_QUANTITY, current.quantity + incoming.quantity),
  };
  return next;
}

export function setCartLineQuantity(
  lines: readonly CartLine[],
  productId: string,
  variantId: string,
  quantity: number,
): CartLine[] {
  if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > MAX_CART_QUANTITY) return [...lines];
  if (quantity === 0) return removeCartLine(lines, productId, variantId);
  return lines.map((line) =>
    line.productId === productId && line.variantId === variantId
      ? { ...line, quantity }
      : line,
  );
}

export function removeCartLine(
  lines: readonly CartLine[],
  productId: string,
  variantId: string,
): CartLine[] {
  return lines.filter((line) => line.productId !== productId || line.variantId !== variantId);
}

/** Grouping supports a multi-vendor display; it does not create separate orders. */
export function groupCartByStore(lines: readonly CartLine[]): CartStoreGroup[] {
  const groups = new Map<string, CartStoreGroup>();
  for (const line of lines) {
    if (validateCartLine(line).length) continue;
    const group = groups.get(line.storeId) ?? {
      storeId: line.storeId,
      storeName: line.storeName,
      lines: [],
      subtotalXof: 0,
    };
    const lineTotal = line.unitPriceXof * line.quantity;
    if (!Number.isSafeInteger(lineTotal) || !Number.isSafeInteger(group.subtotalXof + lineTotal)) continue;
    group.lines.push(line);
    group.subtotalXof += lineTotal;
    groups.set(line.storeId, group);
  }
  return [...groups.values()];
}

/** Display-only total. The server must reprice and recheck stock at checkout. */
export function getCartDisplayTotal(lines: readonly CartLine[]): number {
  return groupCartByStore(lines).reduce((total, group) => total + group.subtotalXof, 0);
}
