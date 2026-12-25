import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { registrations, stores, storeDeliveryProfiles } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { parseSellerDeliveryInput } from "@/modules/delivery-profile";

export const dynamic = "force-dynamic";


export async function GET() {
  if (!process.env.DATABASE_URL) return Response.json({ ok: false }, { status: 503 });
  try {
    const store = await currentSellerStore();
    if (!store) return Response.json({ ok: false, error: "seller_application_required" }, { status: 403 });
    const [profile] = await db.select().from(storeDeliveryProfiles)
      .where(eq(storeDeliveryProfiles.storeId, store.id)).limit(1);
    return Response.json({ ok: true, profile: profile ?? null }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "42P01") {
      return Response.json({ ok: false, error: "delivery_profile_migration_pending" }, { status: 503 });
    }
    return Response.json({ ok: false, error: "delivery_profile_unavailable" }, { status: 503 });
  }
}

export async function PUT(request: Request) {
  const fail = (status: number, error: string) => Response.json({ ok: false, error }, { status });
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
      if (size > 8192) { await reader.cancel(); return fail(413, "body_too_large"); }
      chunks.push(value);
    }
    raw = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    return fail(400, "invalid_body");
  }
  const input = parseSellerDeliveryInput(raw);
  if (!input) return fail(422, "invalid_delivery_profile");

  try {
    const store = await currentSellerStore();
    if (!store) return fail(403, "seller_application_required");
    if (store.status === "suspended") return fail(403, "store_suspended");
    const [profile] = await db.insert(storeDeliveryProfiles).values({
      storeId: store.id,
      ...input,
      updatedAt: new Date(),
    }).onConflictDoUpdate({
      target: storeDeliveryProfiles.storeId,
      set: { ...input, updatedAt: new Date() },
    }).returning();
    return Response.json({ ok: true, profile }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "42P01") {
      return fail(503, "delivery_profile_migration_pending");
    }
    return fail(503, "delivery_profile_save_failed");
  }
}
