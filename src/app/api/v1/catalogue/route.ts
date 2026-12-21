import { and, desc, eq, ilike, inArray, or, gt } from "drizzle-orm";
import { db } from "@/db";
import {
  catalogCategories,
  productMedia,
  products,
  productVariants,
  stores,
} from "@/db/schema";
import { parsePublicCatalogQuery } from "@/modules/public-catalog";

export const dynamic = "force-dynamic";

const fail = () => Response.json(
  { ok: false, error: "catalogue_unavailable" },
  { status: 503, headers: { "Cache-Control": "no-store" } },
);

export async function GET(request: Request) {
  const parsed = parsePublicCatalogQuery(new URL(request.url));
  if (!parsed.value) {
    return Response.json(
      { ok: false, error: "invalid_query", issues: parsed.issues },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const { query, category, page, limit } = parsed.value;
  const filters = [
    eq(products.status, "published"),
    eq(stores.status, "active"),
    eq(catalogCategories.active, true),
    eq(productVariants.active, true),
    gt(productVariants.stockOnHand, productVariants.reservedStock),
  ];
  if (category) filters.push(eq(catalogCategories.slug, category));
  if (query) {
    const escaped = query.replace(/[\\%_]/g, "\\$&");
    const pattern = `%${escaped}%`;
    filters.push(or(
      ilike(products.title, pattern),
      ilike(products.description, pattern),
    )!);
  }

  try {
    const rows = await db
      .selectDistinct({
        id: products.id,
        title: products.title,
        slug: products.slug,
        description: products.description,
        createdAt: products.createdAt,
        storeName: stores.name,
        storeSlug: stores.slug,
        categoryName: catalogCategories.name,
        categorySlug: catalogCategories.slug,
      })
      .from(products)
      .innerJoin(stores, eq(products.storeId, stores.id))
      .innerJoin(catalogCategories, eq(products.categoryId, catalogCategories.id))
      .innerJoin(productVariants, eq(productVariants.productId, products.id))
      .where(and(...filters))
      .orderBy(desc(products.createdAt), desc(products.id))
      .limit(limit + 1)
      .offset((page - 1) * limit);

    const hasMore = rows.length > limit;
    const visibleRows = rows.slice(0, limit);
    const ids = visibleRows.map((row) => row.id);
    if (!ids.length) {
      return Response.json(
        { ok: true, items: [], page, limit, hasMore: false },
        { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } },
      );
    }

    const [variants, media] = await Promise.all([
      db.select({
        id: productVariants.id,
        productId: productVariants.productId,
        sku: productVariants.sku,
        label: productVariants.label,
        priceXof: productVariants.priceXof,
        compareAtPriceXof: productVariants.compareAtPriceXof,
        stockOnHand: productVariants.stockOnHand,
        reservedStock: productVariants.reservedStock,
      }).from(productVariants).where(and(
        inArray(productVariants.productId, ids),
        eq(productVariants.active, true),
        gt(productVariants.stockOnHand, productVariants.reservedStock),
      )),
      db.select({
        id: productMedia.id,
        productId: productMedia.productId,
        url: productMedia.url,
        altText: productMedia.altText,
        sortOrder: productMedia.sortOrder,
      }).from(productMedia).where(inArray(productMedia.productId, ids))
        .orderBy(productMedia.sortOrder),
    ]);

    const variantsByProduct = new Map<string, typeof variants>();
    for (const variant of variants) {
      const current = variantsByProduct.get(variant.productId) ?? [];
      current.push(variant);
      variantsByProduct.set(variant.productId, current);
    }
    const mediaByProduct = new Map<string, typeof media>();
    for (const item of media) {
      if (!/^https:\\/\\//i.test(item.url)) continue;
      const current = mediaByProduct.get(item.productId) ?? [];
      current.push(item);
      mediaByProduct.set(item.productId, current);
    }

    const items = visibleRows.map((row) => ({
      id: row.id,
      title: row.title,
      slug: row.slug,
      description: row.description,
      createdAt: row.createdAt,
      store: { name: row.storeName, slug: row.storeSlug },
      category: { name: row.categoryName, slug: row.categorySlug },
      variants: (variantsByProduct.get(row.id) ?? []).map((variant) => ({
        id: variant.id,
        sku: variant.sku,
        label: variant.label,
        priceXof: variant.priceXof,
        compareAtPriceXof: variant.compareAtPriceXof,
        availableStock: variant.stockOnHand - variant.reservedStock,
      })),
      media: (mediaByProduct.get(row.id) ?? []).map((item) => ({
        url: item.url,
        altText: item.altText,
        sortOrder: item.sortOrder,
      })),
    }));

    return Response.json(
      { ok: true, items, page, limit, hasMore },
      { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } },
    );
  } catch {
    return fail();
  }
}
