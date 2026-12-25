export type PublicCatalogueVariant = {
  id: string;
  label: string | null;
  priceXof: number;
  compareAtPriceXof: number | null;
  inStock: boolean;
};

export type PublicDeliveryProfile = {
  deliveryModes: ("seller_delivery" | "pickup" | "meeting_point")[];
  deliveryZones: string[];
  feeType: "to_agree" | "free" | "fixed" | "quote";
  feeAmountXof: number | null;
  estimatedDelay: string | null;
  instructions: string | null;
};

export type PublicCatalogueItem = {
  delivery?: PublicDeliveryProfile | null;
  id: string;
  title: string;
  slug: string;
  description: string;
  store: { name: string; slug: string };
  category: { name: string; slug: string };
  variants: PublicCatalogueVariant[];
  media: { url: string; altText: string; sortOrder: number }[];
};

export type PublicCataloguePage = {
  items: PublicCatalogueItem[];
  page: number;
  limit: number;
  hasMore: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isText(value: unknown): value is string {
  return typeof value === "string";
}

export function parsePublicCataloguePage(value: unknown): PublicCataloguePage | null {
  if (!isRecord(value) || value.ok !== true || !Array.isArray(value.items)) return null;
  if (!Number.isSafeInteger(value.page) || !Number.isSafeInteger(value.limit) || typeof value.hasMore !== "boolean") {
    return null;
  }

  const items: PublicCatalogueItem[] = [];
  for (const raw of value.items) {
    if (!isRecord(raw) || !isText(raw.id) || !isText(raw.title) || !isText(raw.slug) || !isText(raw.description)) return null;
    if (!isRecord(raw.store) || !isText(raw.store.name) || !isText(raw.store.slug)) return null;
    if (!isRecord(raw.category) || !isText(raw.category.name) || !isText(raw.category.slug)) return null;
    if (!Array.isArray(raw.variants) || !Array.isArray(raw.media)) return null;

    const variants: PublicCatalogueVariant[] = [];
    for (const variant of raw.variants) {
      if (!isRecord(variant) || !isText(variant.id) ||
        !(variant.label === null || isText(variant.label)) ||
        !Number.isSafeInteger(variant.priceXof) || (variant.priceXof as number) <= 0 ||
        !(variant.compareAtPriceXof === null ||
          (Number.isSafeInteger(variant.compareAtPriceXof) && (variant.compareAtPriceXof as number) > 0)) ||
        typeof variant.inStock !== "boolean") return null;
      variants.push({
        id: variant.id,
        label: variant.label,
        priceXof: variant.priceXof as number,
        compareAtPriceXof: variant.compareAtPriceXof as number | null,
        inStock: variant.inStock,
      });
    }

    const media: PublicCatalogueItem["media"] = [];
    for (const image of raw.media) {
      if (!isRecord(image) || !isText(image.url) || !isText(image.altText) || !Number.isSafeInteger(image.sortOrder)) return null;
      try {
        const url = new URL(image.url);
        if (url.protocol !== "https:" || url.username || url.password) return null;
      } catch {
        return null;
      }
      media.push({ url: image.url, altText: image.altText, sortOrder: image.sortOrder as number });
    }

    let delivery: PublicDeliveryProfile | null = null;
    if (raw.delivery !== undefined && raw.delivery !== null) {
      if (!isRecord(raw.delivery) || !Array.isArray(raw.delivery.deliveryModes) ||
          !Array.isArray(raw.delivery.deliveryZones) ||
          !raw.delivery.deliveryModes.every((mode) => mode === "seller_delivery" || mode === "pickup" || mode === "meeting_point") ||
          !raw.delivery.deliveryZones.every((zone) => isText(zone) && zone.trim().length >= 2 && zone.length <= 80) ||
          !(raw.delivery.feeType === "to_agree" || raw.delivery.feeType === "free" || raw.delivery.feeType === "fixed" || raw.delivery.feeType === "quote") ||
          !(raw.delivery.feeAmountXof === null || (Number.isSafeInteger(raw.delivery.feeAmountXof) && (raw.delivery.feeAmountXof as number) > 0)) ||
          !(raw.delivery.estimatedDelay === null || isText(raw.delivery.estimatedDelay)) ||
          !(raw.delivery.instructions === null || isText(raw.delivery.instructions))) return null;
      if ((raw.delivery.feeType === "fixed" && raw.delivery.feeAmountXof === null) ||
          (raw.delivery.feeType !== "fixed" && raw.delivery.feeAmountXof !== null)) return null;
      delivery = {
        deliveryModes: raw.delivery.deliveryModes as PublicDeliveryProfile["deliveryModes"],
        deliveryZones: raw.delivery.deliveryZones as string[],
        feeType: raw.delivery.feeType as PublicDeliveryProfile["feeType"],
        feeAmountXof: raw.delivery.feeAmountXof as number | null,
        estimatedDelay: raw.delivery.estimatedDelay as string | null,
        instructions: raw.delivery.instructions as string | null,
      };
    }

    items.push({
      id: raw.id,
      delivery,
      title: raw.title,
      slug: raw.slug,
      description: raw.description,
      store: { name: raw.store.name, slug: raw.store.slug },
      category: { name: raw.category.name, slug: raw.category.slug },
      variants,
      media,
    });
  }

  return {
    items,
    page: value.page as number,
    limit: value.limit as number,
    hasMore: value.hasMore,
  };
}

export function getStartingPrice(variants: PublicCatalogueVariant[]): number | null {
  const available = variants.filter((variant) => variant.inStock).map((variant) => variant.priceXof);
  return available.length ? Math.min(...available) : null;
}

export function formatXof(amount: number): string {
  if (!Number.isSafeInteger(amount) || amount <= 0) return "Prix indisponible";
  return `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }).format(amount)} FCFA`;
}
