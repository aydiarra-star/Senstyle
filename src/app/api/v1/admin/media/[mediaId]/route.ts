import { get } from "@vercel/blob";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { productMedia } from "@/db/schema";
import { getSenstyleAdmin } from "@/lib/auth/admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ mediaId: string }> }) {
  if (!await getSenstyleAdmin()) return new Response("Forbidden", { status: 403, headers: { "Cache-Control": "no-store" } });
  const { mediaId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(mediaId)) return new Response("Not found", { status: 404 });
  try {
    const [media] = await db.select({ pathname: productMedia.url }).from(productMedia).where(eq(productMedia.id, mediaId)).limit(1);
    if (!media || !media.pathname.startsWith("seller-products/") || media.pathname.includes("..")) return new Response("Not found", { status: 404 });
    const file = await get(media.pathname, { access: "private" });
    if (!file || file.statusCode !== 200 || !["image/jpeg", "image/png", "image/webp"].includes(file.blob.contentType)) return new Response("Not found", { status: 404 });
    return new Response(file.stream, { status: 200, headers: {
      "Content-Type": file.blob.contentType, "Content-Disposition": "inline",
      "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    } });
  } catch { return new Response("Image unavailable", { status: 503 }); }
}
