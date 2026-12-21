export type PublicCatalogueVariant = {
  id: string;
  label: string | null;
  priceXof: number;
  compareAtPriceXof: number | null;
  inStock: boolean;
};

export type PublicCatalogueItem = {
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

    items.push({
      id: raw.id,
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
