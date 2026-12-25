import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { catalogCategories } from "@/db/schema";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const categories = await db
      .select({
        id: catalogCategories.id,
        name: catalogCategories.name,
        slug: catalogCategories.slug,
        parentId: catalogCategories.parentId,
        sortOrder: catalogCategories.sortOrder,
      })
      .from(catalogCategories)
      .where(eq(catalogCategories.active, true))
      .orderBy(asc(catalogCategories.sortOrder), asc(catalogCategories.name));

    return Response.json(
      { ok: true, items: categories },
      { headers: { "Cache-Control": "public, max-age=300, stale-while-revalidate=600" } },
    );
  } catch {
    return Response.json(
      { ok: false, error: "categories_unavailable" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
