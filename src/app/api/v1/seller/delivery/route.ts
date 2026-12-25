import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { registrations, stores, storeDeliveryProfiles } from "@/db/schema";
import { auth } from "@/lib/auth/server";

export const dynamic = "force-dynamic";

const MODES = ["seller_delivery", "pickup", "meeting_point"] as const;
const FEES = ["to_agree", "free", "fixed", "quote"] as const;

type DeliveryInput = {
  deliveryModes: (typeof MODES)[number][];
  deliveryZones: string[];
  feeType: (typeof FEES)[number];
  feeAmountXof: number | null;
  estimatedDelay: string | null;
  instructions: string | null;
  isPublic: boolean;
};

async function currentSellerStore() {
  const { data } = await auth.getSession();
  const subject = data?.user?.id;
  if (!subject || data?.user?.emailVerified !== true) return null;
  const [registration] = await db.select({ id: registrations.id })
    .from(registrations).where(and(
      eq(registrations.ownerSubject, subject),
      eq(registrations.role, "vendeur"),
    )).limit(1);
  if (!registration) return null;
  const [store] = await db.select({
    id: stores.id,
    status: stores.status,
  }).from(stores).where(eq(stores.ownerSubject, subject)).limit(1);
  return store ?? null;
}

function parseDeliveryInput(value: unknown): DeliveryInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  if (!Array.isArray(data.deliveryModes) || data.deliveryModes.length < 1 ||
      data.deliveryModes.length > MODES.length ||
      data.deliveryModes.some((mode) => typeof mode !== "string" || !MODES.includes(mode as (typeof MODES)[number])) ||
      new Set(data.deliveryModes).size !== data.deliveryModes.length) return null;
  if (!Array.isArray(data.deliveryZones) || data.deliveryZones.length > 20 ||
      data.deliveryZones.some((zone) => typeof zone !== "string" || zone.trim().length < 2 || zone.trim().length > 80) ||
      new Set(data.deliveryZones.map((zone) => typeof zone === "string" ? zone.trim().toLocaleLowerCase("fr") : "")).size !== data.deliveryZones.length) return null;
  if (typeof data.feeType !== "string" || !FEES.includes(data.feeType as (typeof FEES)[number])) return null;
  const feeAmountXof = data.feeAmountXof === null ? null : data.feeAmountXof;
  if (data.feeType === "fixed") {
    if (typeof feeAmountXof !== "number" || !Number.isSafeInteger(feeAmountXof) || feeAmountXof <= 0) return null;
  } else if (feeAmountXof !== null) return null;
  const estimatedDelay = data.estimatedDelay === null ? null :
    typeof data.estimatedDelay === "string" ? data.estimatedDelay.trim() : "";
  const instructions = data.instructions === null ? null :
    typeof data.instructions === "string" ? data.instructions.trim() : "";
  if (estimatedDelay !== null && (estimatedDelay.length < 2 || estimatedDelay.length > 120)) return null;
  if (instructions !== null && instructions.length > 500) return null;
  if (typeof data.isPublic !== "boolean" || (data.isPublic && data.deliveryZones.length === 0)) return null;
  return {
    deliveryModes: data.deliveryModes as DeliveryInput["deliveryModes"],
    deliveryZones: data.deliveryZones.map((zone) => (zone as string).trim()),
    feeType: data.feeType as DeliveryInput["feeType"],
    feeAmountXof: feeAmountXof as number | null,
    estimatedDelay: estimatedDelay || null,
    instructions: instructions || null,
    isPublic: data.isPublic,
  };
}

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
  } catch {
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
  const input = parseDeliveryInput(raw);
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
  } catch {
    return fail(503, "delivery_profile_save_failed");
  }
}
