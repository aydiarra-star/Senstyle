import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { moderationAuditLog, productReports, products, stores } from "@/db/schema";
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
    const applied = await db.transaction(async (tx) => {
      const [updated] = await tx.update(stores).set({
        status: decision === "approve" ? "active" : "suspended",
        updatedAt: new Date(),
      }).where(and(eq(stores.id, targetId), eq(stores.status, "pending_review"))).returning({ id: stores.id });
      if (!updated) return false;
      await tx.insert(moderationAuditLog).values({
        actorSubject: admin.id, actorEmail: admin.email, targetType: "store", targetId,
        decision, previousStatus: "pending_review", nextStatus: decision === "approve" ? "active" : "suspended",
      });
      return true;
    });
    if (!applied) return fail(409, "store_already_reviewed");
    return Response.json({ ok: true, message: decision === "approve" ? "Boutique approuvée. Les produits en examen restent à valider séparément." : "Boutique suspendue." }, { headers: { "Cache-Control": "no-store" } });
  }

  if (targetType === "product" && (decision === "publish" || decision === "reject")) {
    const applied = await db.transaction(async (tx) => {
      const [product] = await tx.select({ id: products.id, status: products.status, storeStatus: stores.status }).from(products)
        .innerJoin(stores, eq(products.storeId, stores.id))
        .where(and(eq(products.id, targetId), eq(products.status, "pending_review"))).limit(1);
      if (!product) return "missing" as const;
      if (decision === "publish" && product.storeStatus !== "active") return "store_inactive" as const;
      const nextStatus = decision === "publish" ? "published" : "archived";
      const [updated] = await tx.update(products).set({
        status: nextStatus, publishedAt: decision === "publish" ? new Date() : null, updatedAt: new Date(),
      }).where(and(eq(products.id, targetId), eq(products.status, "pending_review"))).returning({ id: products.id });
      if (!updated) return "conflict" as const;
      await tx.insert(moderationAuditLog).values({
        actorSubject: admin.id, actorEmail: admin.email, targetType: "product", targetId,
        decision, previousStatus: product.status, nextStatus,
      });
      return "applied" as const;
    });
    if (applied === "missing") return fail(404, "pending_product_not_found");
    if (applied === "store_inactive") return fail(409, "store_must_be_approved_first");
    if (applied === "conflict") return fail(409, "product_already_reviewed");
    return Response.json({ ok: true, message: decision === "publish" ? "Produit publié." : "Produit refusé et archivé." }, { headers: { "Cache-Control": "no-store" } });
  }

  if (targetType === "report" && (decision === "actioned" || decision === "dismissed")) {
    const applied = await db.transaction(async (tx) => {
      const [report] = await tx.select({ id: productReports.id, productId: productReports.productId, status: productReports.status }).from(productReports).where(and(
        eq(productReports.id, targetId), inArray(productReports.status, ["open", "reviewing"]),
      )).limit(1);
      if (!report) return "missing" as const;
      const [updatedReport] = await tx.update(productReports).set({
        status: decision, reviewedAt: new Date(),
      }).where(and(eq(productReports.id, targetId), inArray(productReports.status, ["open", "reviewing"])))
        .returning({ id: productReports.id });
      if (!updatedReport) return "conflict" as const;
      await tx.insert(moderationAuditLog).values({
        actorSubject: admin.id, actorEmail: admin.email, targetType: "report", targetId,
        relatedTargetId: report.productId, decision, previousStatus: report.status, nextStatus: decision,
      });
      if (decision === "actioned") {
        const [product] = await tx.select({ status: products.status }).from(products).where(eq(products.id, report.productId)).limit(1);
        if (product && product.status !== "archived") {
          await tx.update(products).set({ status: "archived", publishedAt: null, updatedAt: new Date() })
            .where(eq(products.id, report.productId));
          await tx.insert(moderationAuditLog).values({
            actorSubject: admin.id, actorEmail: admin.email, targetType: "product", targetId: report.productId,
            relatedTargetId: targetId, decision: "actioned", previousStatus: product.status, nextStatus: "archived",
          });
        }
      }
      return "applied" as const;
    });
    if (applied === "missing") return fail(404, "open_report_not_found");
    if (applied === "conflict") return fail(409, "report_already_reviewed");
    return Response.json({ ok: true, message: decision === "actioned" ? "Produit retiré du catalogue et signalement traité." : "Signalement classé sans suite." }, { headers: { "Cache-Control": "no-store" } });
  }

  return fail(422, "unsupported_decision");
}
