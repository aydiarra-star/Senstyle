import { get } from "@vercel/blob";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { productMedia, products, stores } from "@/db/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ mediaId: string }> },
) {
  const { mediaId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(mediaId)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    const [media] = await db.select({
      pathname: productMedia.url,
    })
      .from(productMedia)
      .innerJoin(products, eq(productMedia.productId, products.id))
      .innerJoin(stores, eq(products.storeId, stores.id))
      .where(and(
        eq(productMedia.id, mediaId),
        eq(products.status, "published"),
        eq(stores.status, "active"),
      ))
      .limit(1);

    if (!media || !media.pathname.startsWith("seller-products/")) {
      return new Response("Not found", { status: 404 });
    }

    const file = await get(media.pathname, { access: "private" });
    if (!file || file.statusCode !== 200) {
      return new Response("Not found", { status: 404 });
    }

    return new Response(file.stream, {
      status: 200,
      headers: {
        "Content-Type": file.blob.contentType || "application/octet-stream",
        "Content-Disposition": "inline",
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("Image unavailable", { status: 503 });
  }
}
