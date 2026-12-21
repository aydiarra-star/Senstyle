import { and, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/db";
import {
  catalogCategories,
  productMedia,
  products,
  productVariants,
  stores,
} from "@/db/schema";
import { isSafePublicMediaUrl, isValidPublicSlug } from "@/modules/public-catalog";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ storeSlug: string; productSlug: string }>;
};

const unavailable = () => Response.json(
  { ok: false, error: "catalogue_unavailable" },
  { status: 503, headers: { "Cache-Control": "no-store" } },
);

export async function GET(_request: Request, { params }: RouteContext) {
  const { storeSlug, productSlug } = await params;
  if (!isValidPublicSlug(storeSlug) || !isValidPublicSlug(productSlug)) {
    return Response.json(
      { ok: false, error: "invalid_slug" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const [product] = await db
      .select({
        id: products.id,
        title: products.title,
        slug: products.slug,
        description: products.description,
        createdAt: products.createdAt,
        storeId: stores.id,
        storeName: stores.name,
        storeSlug: stores.slug,
        categoryName: catalogCategories.name,
        categorySlug: catalogCategories.slug,
      })
      .from(products)
      .innerJoin(stores, eq(products.storeId, stores.id))
      .innerJoin(catalogCategories, eq(products.categoryId, catalogCategories.id))
      .innerJoin(
        productVariants,
        and(
          eq(productVariants.productId, products.id),
          eq(productVariants.active, true),
          gt(productVariants.stockOnHand, productVariants.reservedStock),
        ),
      )
      .where(and(
        eq(stores.slug, storeSlug),
        eq(products.slug, productSlug),
        eq(products.status, "published"),
        eq(stores.status, "active"),
        eq(catalogCategories.active, true),
      ))
      .limit(1);

    if (!product) {
      return Response.json(
        { ok: false, error: "product_not_found" },
        { status: 404, headers: { "Cache-Control": "no-store" } },
      );
    }

    const [variants, media] = await Promise.all([
      db.select({
        id: productVariants.id,
        label: productVariants.label,
        priceXof: productVariants.priceXof,
        compareAtPriceXof: productVariants.compareAtPriceXof,
        stockOnHand: productVariants.stockOnHand,
        reservedStock: productVariants.reservedStock,
      }).from(productVariants).where(and(
        eq(productVariants.productId, product.id),
        eq(productVariants.active, true),
        gt(productVariants.stockOnHand, productVariants.reservedStock),
      )),
      db.select({
        productId: productMedia.productId,
        url: productMedia.url,
        altText: productMedia.altText,
        sortOrder: productMedia.sortOrder,
      }).from(productMedia).where(eq(productMedia.productId, product.id))
        .orderBy(productMedia.sortOrder),
    ]);

    return Response.json(
      {
        ok: true,
        item: {
          id: product.id,
          title: product.title,
          slug: product.slug,
          description: product.description,
          createdAt: product.createdAt,
          store: { name: product.storeName, slug: product.storeSlug },
          category: { name: product.categoryName, slug: product.categorySlug },
          variants: variants.map((variant) => ({
            id: variant.id,
            label: variant.label,
            priceXof: variant.priceXof,
            compareAtPriceXof: variant.compareAtPriceXof,
            inStock: variant.stockOnHand > variant.reservedStock,
          })),
          media: media.filter((item) => isSafePublicMediaUrl(item.url)).map((item) => ({
            url: item.url,
            altText: item.altText,
            sortOrder: item.sortOrder,
          })),
        },
      },
      { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60" } },
    );
  } catch {
    return unavailable();
  }
}
