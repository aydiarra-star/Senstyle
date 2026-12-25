import { and, asc, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { productMedia, productReports, products, productVariants, registrations, stores } from "@/db/schema";
import { getSenstyleAdmin } from "@/lib/auth/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const admin = await getSenstyleAdmin();
  if (!admin) return Response.json({ ok: false, error: "admin_required" }, { status: 403, headers: { "Cache-Control": "no-store" } });
  try {
    const [pendingStores, pendingProducts, openReports] = await Promise.all([
      db.select({
        id: stores.id, name: stores.name, slug: stores.slug, region: stores.region,
        createdAt: stores.createdAt, ownerSubject: stores.ownerSubject,
        applicantEmail: registrations.email,
      }).from(stores)
        .leftJoin(registrations, and(eq(registrations.ownerSubject, stores.ownerSubject), eq(registrations.role, "vendeur")))
        .where(eq(stores.status, "pending_review")).orderBy(asc(stores.createdAt)),
      db.select({
        id: products.id, title: products.title, description: products.description,
        createdAt: products.createdAt, storeId: stores.id, storeName: stores.name,
        storeStatus: stores.status, mediaId: productMedia.id, mediaUrl: productMedia.url, mediaAlt: productMedia.altText,
        priceXof: productVariants.priceXof, stock: productVariants.stockOnHand,
      }).from(products)
        .innerJoin(stores, eq(products.storeId, stores.id))
        .leftJoin(productMedia, eq(productMedia.productId, products.id))
        .leftJoin(productVariants, eq(productVariants.productId, products.id))
        .where(eq(products.status, "pending_review")).orderBy(asc(products.createdAt)),
      db.select({
        id: productReports.id, productId: products.id, title: products.title,
        storeName: stores.name, reason: productReports.reason, details: productReports.details,
        createdAt: productReports.createdAt, status: productReports.status,
      }).from(productReports)
        .innerJoin(products, eq(productReports.productId, products.id))
        .innerJoin(stores, eq(products.storeId, stores.id))
        .where(inArray(productReports.status, ["open", "reviewing"]))
        .orderBy(asc(productReports.createdAt)),
    ]);
    const productsWithAdminMedia = pendingProducts.map((item) => ({ ...item, mediaUrl: item.mediaId && item.mediaUrl?.startsWith("seller-products/") ? `/api/v1/admin/media/${item.mediaId}` : item.mediaUrl }));
    return Response.json({ ok: true, pendingStores, pendingProducts: productsWithAdminMedia, openReports }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, error: "admin_reviews_unavailable" }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
