import { and, eq, gt } from "drizzle-orm";
import { db } from "@/db";
import {
  catalogCategories,
  productMedia,
  products,
  productVariants,
  stores,
  storeDeliveryProfiles,
} from "@/db/schema";
import {
  isValidPublicSlug,
  serializePublicMedia,
  serializePublicVariant,
} from "@/modules/public-catalog";

export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ storeSlug: string; productSlug: string }>;
};

const unavailable = () => Response.json(
  { ok: false, error: "catalogue_unavailable" },
  { status: 503, headers: { "Cache-Control": "no-store" } },
);

export async function GET(request: Request, { params }: RouteContext) {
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
        storeId: products.storeId,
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

    let delivery: {
      deliveryModes: string[];
      deliveryZones: string[];
      feeType: string;
      feeAmountXof: number | null;
      estimatedDelay: string | null;
      instructions: string | null;
    } | null = null;
    try {
      const [profile] = await db.select({
        deliveryModes: storeDeliveryProfiles.deliveryModes,
        deliveryZones: storeDeliveryProfiles.deliveryZones,
        feeType: storeDeliveryProfiles.feeType,
        feeAmountXof: storeDeliveryProfiles.feeAmountXof,
        estimatedDelay: storeDeliveryProfiles.estimatedDelay,
        instructions: storeDeliveryProfiles.instructions,
      }).from(storeDeliveryProfiles).where(and(
        eq(storeDeliveryProfiles.storeId, product.storeId),
        eq(storeDeliveryProfiles.isPublic, true),
      )).limit(1);
      delivery = profile ?? null;
    } catch (error) {
      if (!(error && typeof error === "object" && "code" in error && error.code === "42P01")) throw error;
      // The profile table is added by migration 0006; keep existing catalogue pages readable until it is applied.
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
        id: productMedia.id,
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
          delivery: delivery ?? null,
          title: product.title,
          slug: product.slug,
          description: product.description,
          createdAt: product.createdAt,
          store: { name: product.storeName, slug: product.storeSlug },
          category: { name: product.categoryName, slug: product.categorySlug },
          variants: variants.map(serializePublicVariant),
          media: media.map((item) => serializePublicMedia({
            ...item,
            url: item.url.startsWith("seller-products/")
              ? new URL(`/api/v1/media/${item.id}`, request.url).toString()
              : item.url,
          })).filter((item) => item !== null),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    return unavailable();
  }
}
