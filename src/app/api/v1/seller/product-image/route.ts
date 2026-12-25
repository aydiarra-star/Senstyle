import { and, eq } from "drizzle-orm";
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { NextResponse } from "next/server";
import { db } from "@/db";
import { registrations, stores } from "@/db/schema";
import { auth } from "@/lib/auth/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const fail = (status: number, error: string) =>
    NextResponse.json({ ok: false, error }, { status });

  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return fail(403, "cross_site_request");
  }
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return fail(403, "invalid_origin");
  }

  try {
    const body = await request.json() as HandleUploadBody;
    const jsonResponse = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname) => {
        const { data } = await auth.getSession();
        const user = data?.user;
        if (!user?.id || user.emailVerified !== true) {
          throw new Error("A verified seller session is required");
        }

        const [registration] = await db.select({ id: registrations.id })
          .from(registrations)
          .where(and(
            eq(registrations.ownerSubject, user.id),
            eq(registrations.role, "vendeur"),
          ))
          .limit(1);
        if (!registration) throw new Error("Seller application required");

        const [store] = await db.select({
          id: stores.id,
          status: stores.status,
        })
          .from(stores)
          .where(eq(stores.ownerSubject, user.id))
          .limit(1);
        if (!store) throw new Error("Seller store required");
        if (store.status === "suspended") {
          throw new Error("Suspended stores cannot upload product images");
        }
        if (!pathname.startsWith(`seller-products/${store.id}/`)) {
          throw new Error("Invalid seller upload path");
        }

        return {
          allowedContentTypes: ["image/jpeg", "image/png", "image/webp"],
          maximumSizeInBytes: 5 * 1024 * 1024,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ ownerSubject: user.id, storeId: store.id }),
        };
      },
    });
    return NextResponse.json(jsonResponse);
  } catch (error) {
    return fail(400, error instanceof Error ? error.message : "upload_not_authorized");
  }
}
