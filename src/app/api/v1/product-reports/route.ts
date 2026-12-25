import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { productReports, products, stores } from "@/db/schema";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

const reasons = new Set([
  "inappropriate_image",
  "counterfeit",
  "prohibited_item",
  "misleading_listing",
  "stolen_content",
  "other",
]);

export async function POST(request: Request) {
  const fail = (status: number, error: string) =>
    Response.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });

  if (!process.env.DATABASE_URL) return fail(503, "database_unavailable");
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "cross_site_request");
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) return fail(403, "invalid_origin");
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(415, "json_required");

  let raw: unknown;
  try {
    const reader = request.body?.getReader();
    if (!reader) return fail(400, "invalid_body");
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2048) {
        await reader.cancel();
        return fail(413, "body_too_large");
      }
      chunks.push(value);
    }
    raw = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return fail(400, "invalid_body");
  }

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return fail(422, "invalid_report");
  const input = raw as Record<string, unknown>;
  const productId = typeof input.productId === "string" ? input.productId : "";
  const reason = typeof input.reason === "string" ? input.reason : "";
  const details = typeof input.details === "string" ? input.details.trim() : "";
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(productId) ||
    !reasons.has(reason) ||
    details.length > 1000
  ) return fail(422, "invalid_report");

  try {
    const { data } = await auth.getSession();
    const user = data?.user;
    if (!user?.id || user.emailVerified !== true) return fail(401, "verified_account_required");

    const [product] = await db.select({
      id: products.id,
      ownerSubject: stores.ownerSubject,
    }).from(products)
      .innerJoin(stores, eq(products.storeId, stores.id))
      .where(and(
        eq(products.id, productId),
        eq(products.status, "published"),
        eq(stores.status, "active"),
      ))
      .limit(1);

    if (!product) return fail(404, "product_not_found");
    if (product.ownerSubject === user.id) return fail(403, "cannot_report_own_product");

    await db.insert(productReports).values({
      productId,
      reporterSubject: user.id,
      reason: reason as "inappropriate_image" | "counterfeit" | "prohibited_item" | "misleading_listing" | "stolen_content" | "other",
      details: details || null,
    });
    return Response.json({ ok: true }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "23505") {
      return fail(409, "already_reported");
    }
    return fail(503, "report_unavailable");
  }
}
