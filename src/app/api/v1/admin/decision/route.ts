import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { productReports, products, stores } from "@/db/schema";
import { getSenstyleAdmin } from "@/lib/auth/admin";
import { readJsonBody } from "@/modules/read-json-body";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status, headers: { "Cache-Control": "no-store" } });
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403, "cross_site_request");
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return fail(403, "invalid_origin");
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") return fail(415, "json_required");
  const admin = await getSenstyleAdmin();
  if (!admin) return fail(403, "admin_required");

  const parsedBody = await readJsonBody(request, 2048);
  if (!parsedBody.ok) return fail(parsedBody.error === "body_too_large" ? 413 : 400, parsedBody.error);
  const input = parsedBody.value;
  if (!input || typeof input !== "object" || Array.isArray(input)) return fail(422, "invalid_decision");
  const body = input as Record<string, unknown>;
  const targetId = typeof body.targetId === "string" ? body.targetId : "";
  const targetType = body.targetType;
  const decision = body.decision;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(targetId)) return fail(422, "invalid_target");

  if (targetType === "store" && (decision === "approve" || decision === "reject")) {
    const [updated] = await db.update(stores).set({
      status: decision === "approve" ? "active" : "suspended",
      updatedAt: new Date(),
    }).where(and(eq(stores.id, targetId), eq(stores.status, "pending_review"))).returning({ id: stores.id });
    if (!updated) return fail(409, "store_already_reviewed");
    return Response.json({ ok: true, message: decision === "approve" ? "Boutique approuvée. Les produits en examen restent à valider séparément." : "Boutique suspendue." }, { headers: { "Cache-Control": "no-store" } });
  }

  if (targetType === "product" && (decision === "publish" || decision === "reject")) {
    const [product] = await db.select({ id: products.id, storeStatus: stores.status }).from(products)
      .innerJoin(stores, eq(products.storeId, stores.id))
      .where(and(eq(products.id, targetId), eq(products.status, "pending_review"))).limit(1);
    if (!product) return fail(404, "pending_product_not_found");
    if (decision === "publish" && product.storeStatus !== "active") return fail(409, "store_must_be_approved_first");
    const [updated] = await db.update(products).set({
      status: decision === "publish" ? "published" : "archived",
      publishedAt: decision === "publish" ? new Date() : null,
      updatedAt: new Date(),
    }).where(and(eq(products.id, targetId), eq(products.status, "pending_review"))).returning({ id: products.id });
    if (!updated) return fail(409, "product_already_reviewed");
    return Response.json({ ok: true, message: decision === "publish" ? "Produit publié." : "Produit refusé et archivé." }, { headers: { "Cache-Control": "no-store" } });
  }

  if (targetType === "report" && (decision === "actioned" || decision === "dismissed")) {
    const [report] = await db.select({ id: productReports.id, productId: productReports.productId }).from(productReports).where(and(
      eq(productReports.id, targetId),
      inArray(productReports.status, ["open", "reviewing"]),
    )).limit(1);
    if (!report) return fail(404, "open_report_not_found");
    const applied = await db.transaction(async (tx) => {
      const [updatedReport] = await tx.update(productReports).set({
        status: decision,
        reviewedAt: new Date(),
      }).where(and(
        eq(productReports.id, targetId),
        inArray(productReports.status, ["open", "reviewing"]),
      )).returning({ id: productReports.id });
      if (!updatedReport) return false;
      if (decision === "actioned") {
        await tx.update(products).set({
          status: "archived",
          publishedAt: null,
          updatedAt: new Date(),
        }).where(eq(products.id, report.productId));
      }
      return true;
    });
    if (!applied) return fail(409, "report_already_reviewed");
    return Response.json({ ok: true, message: decision === "actioned" ? "Produit retiré du catalogue et signalement traité." : "Signalement classé sans suite." }, { headers: { "Cache-Control": "no-store" } });
  }

  return fail(422, "unsupported_decision");
}
