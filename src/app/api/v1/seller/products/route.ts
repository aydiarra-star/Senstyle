import { get } from "@vercel/blob";
import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  catalogCategories,
  productMedia,
  products,
  productVariants,
  registrations,
  stores,
} from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { getInitialProductStatus } from "@/modules/product-publication";

export const dynamic = "force-dynamic";

type ProductImageInput = { imagePath: string; imageAlt: string };
type ProductInput = {
  title: string;
  description: string;
  categoryId: string;
  sku: string;
  priceXof: number;
  stockOnHand: number;
  images: ProductImageInput[];
};

const MAX_PRODUCT_IMAGES = 8;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

function slugify(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 150);
}

function parseProduct(value: unknown): ProductInput | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const data = value as Record<string, unknown>;
  const title = typeof data.title === "string" ? data.title.trim() : "";
  const description = typeof data.description === "string" ? data.description.trim() : "";
  const categoryId = typeof data.categoryId === "string" ? data.categoryId.trim() : "";
  const sku = typeof data.sku === "string" ? data.sku.trim() : "";
  const priceXof = data.priceXof;
  const stockOnHand = data.stockOnHand;
  const rawImages = data.images;
  if (!Array.isArray(rawImages) || rawImages.length < 1 || rawImages.length > MAX_PRODUCT_IMAGES) return null;
  const images: ProductImageInput[] = [];
  for (const rawImage of rawImages) {
    if (!rawImage || typeof rawImage !== "object" || Array.isArray(rawImage)) return null;
    const image = rawImage as Record<string, unknown>;
    const imagePath = typeof image.imagePath === "string" ? image.imagePath.trim() : "";
    const imageAlt = typeof image.imageAlt === "string" ? image.imageAlt.trim() : "";
    if (
      imagePath.length < 20 || imagePath.length > 512 ||
      !/^seller-products\/[0-9a-f-]{36}\/[A-Za-z0-9._/-]+$/.test(imagePath) ||
      imagePath.includes("..") || imageAlt.length < 3 || imageAlt.length > 240
    ) return null;
    images.push({ imagePath, imageAlt });
  }
  if (
    title.length < 2 || title.length > 180 ||
    description.length < 10 || description.length > 5000 ||
    !/^[a-z0-9_-]{1,64}$/.test(categoryId) ||
    sku.length < 2 || sku.length > 80 ||
    typeof priceXof !== "number" || !Number.isSafeInteger(priceXof) || priceXof <= 0 ||
    typeof stockOnHand !== "number" || !Number.isSafeInteger(stockOnHand) || stockOnHand < 0 || stockOnHand > 1000000
  ) return null;
  return { title, description, categoryId, sku, priceXof, stockOnHand, images };
}

async function currentSeller() {
  const { data } = await auth.getSession();
  const user = data?.user;
  const subject = user?.id;
  if (!subject || user.emailVerified !== true) return null;
  const [registration] = await db.select({
    shop: registrations.shop,
    region: registrations.region,
  }).from(registrations).where(and(
    eq(registrations.ownerSubject, subject),
    eq(registrations.role, "vendeur"),
  )).limit(1);
  if (!registration) return null;

  let [store] = await db.select({
    id: stores.id,
    name: stores.name,
    slug: stores.slug,
    status: stores.status,
    region: stores.region,
  }).from(stores).where(eq(stores.ownerSubject, subject)).limit(1);

  if (!store) {
    const name = registration.shop?.trim() || "Boutique en examen";
    const slug = `${slugify(name) || "boutique"}-${crypto.randomUUID().slice(0, 8)}`;
    const [created] = await db.insert(stores).values({
      ownerSubject: subject,
      name,
      slug,
      region: registration.region,
      status: "pending_review",
    }).onConflictDoNothing({ target: stores.ownerSubject }).returning({
      id: stores.id,
      name: stores.name,
      slug: stores.slug,
      status: stores.status,
      region: stores.region,
    });
    if (created) {
      store = created;
    } else {
      const [existing] = await db.select({
        id: stores.id,
        name: stores.name,
        slug: stores.slug,
        status: stores.status,
        region: stores.region,
      }).from(stores).where(eq(stores.ownerSubject, subject)).limit(1);
      if (!existing) throw new Error("store_creation_conflict");
      store = existing;
    }
  }
  return store;
}

export async function GET() {
  if (!process.env.DATABASE_URL) return Response.json({ ok: false }, { status: 503 });
  try {
    const store = await currentSeller();
    if (!store) return Response.json({ ok: false, error: "seller_application_required" }, { status: 403 });
    const items = await db.select({
      id: products.id,
      title: products.title,
      status: products.status,
      createdAt: products.createdAt,
      categoryName: catalogCategories.name,
      priceXof: productVariants.priceXof,
      stockOnHand: productVariants.stockOnHand,
    }).from(products)
      .innerJoin(catalogCategories, eq(products.categoryId, catalogCategories.id))
      .leftJoin(productVariants, eq(productVariants.productId, products.id))
      .where(eq(products.storeId, store.id))
      .orderBy(desc(products.createdAt), asc(products.title));
    return Response.json({ ok: true, store, items }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, error: "seller_products_unavailable" }, { status: 503 });
  }
}

export async function POST(request: Request) {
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
  const input = parseProduct(raw);
  if (!input) return fail(422, "invalid_product");

  try {
    const store = await currentSeller();
    if (!store) return fail(403, "seller_application_required");
    if (store.status === "suspended") return fail(403, "store_suspended");
    if (input.images.some(image => !image.imagePath.startsWith(`seller-products/${store.id}/`))) {
      return fail(422, "invalid_product_image");
    }

    const verifiedImages = await Promise.all(input.images.map(async image => {
      const blob = await get(image.imagePath, { access: "private" });
      if (
        !blob || blob.statusCode !== 200 ||
        !IMAGE_TYPES.includes(blob.blob.contentType) ||
        blob.blob.size > MAX_IMAGE_SIZE
      ) return null;
      return image;
    }));
    if (verifiedImages.some(image => image === null)) return fail(422, "invalid_product_image");

    const [category] = await db.select({ id: catalogCategories.id })
      .from(catalogCategories).where(and(
        eq(catalogCategories.id, input.categoryId),
        eq(catalogCategories.active, true),
      )).limit(1);
    if (!category) return fail(422, "invalid_category");

    const productSlug = `${slugify(input.title) || "article"}-${crypto.randomUUID().slice(0, 8)}`;
    const productStatus = getInitialProductStatus(store.status);
    const created = await db.transaction(async (tx) => {
      const [product] = await tx.insert(products).values({
        storeId: store.id,
        categoryId: input.categoryId,
        title: input.title,
        slug: productSlug,
        description: input.description,
        status: productStatus,
        publishedAt: null,
      }).returning({ id: products.id, title: products.title, status: products.status });
      await tx.insert(productMedia).values(verifiedImages.map((image, sortOrder) => ({
        productId: product.id,
        url: image!.imagePath,
        altText: image!.imageAlt,
        sortOrder,
      })));
      await tx.insert(productVariants).values({
        productId: product.id,
        sku: input.sku,
        priceXof: input.priceXof,
        stockOnHand: input.stockOnHand,
        reservedStock: 0,
        active: true,
      });
      return product;
    });
    return Response.json({
      ok: true,
      item: created,
      message: "Produit enregistré. Il sera examiné par l’équipe avant toute publication.",
    }, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch {
    return fail(503, "product_creation_failed");
  }
}
