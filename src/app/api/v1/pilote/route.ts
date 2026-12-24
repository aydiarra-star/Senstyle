import { db } from "@/db";
import { registrations } from "@/db/schema";
import { parseRegistration } from "@/modules/pilot";
import { auth } from "@/lib/auth/server";

let start = 0,
  count = 0;
export async function POST(request: Request) {
  const fail = (status: number) => Response.json({ ok: false }, { status });
  if (!process.env.DATABASE_URL) return fail(503);
  if (request.headers.get("sec-fetch-site") === "cross-site") return fail(403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail(415);
  if (Number(request.headers.get("content-length")) > 2048) return fail(413);
  const now = Date.now();
  if (now - start > 60000) {
    start = now;
    count = 0;
  }
  if (++count > 60) return fail(429);
  let data;
  try {
    const reader = request.body?.getReader();
    if (!reader) return fail(400);
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 2048) {
        await reader.cancel();
        return fail(413);
      }
      chunks.push(value);
    }
    data = parseRegistration(JSON.parse(Buffer.concat(chunks).toString()));
  } catch {
    return fail(400);
  }
  if (!data) return fail(422);
  let values: typeof registrations.$inferInsert = data;
  if (data.role === "vendeur") {
    const { data: session } = await auth.getSession();
    if (!session?.user) return fail(401);
    if (session.user.email.trim().toLowerCase() !== data.email) return fail(403);
    values = { ...data, ownerSubject: session.user.id };
  }
  try {
    const inserted = await db
      .insert(registrations)
      .values(values)
      .onConflictDoNothing()
      .returning({ id: registrations.id });
    // Report duplicate seller applications explicitly instead of returning a
    // false success when the unique email/role or owner-subject constraint wins.
    if (data.role === "vendeur" && inserted.length === 0) return fail(409);
    return Response.json({ ok: true }, { status: 202 });
  } catch {
    return fail(503);
  }
}
