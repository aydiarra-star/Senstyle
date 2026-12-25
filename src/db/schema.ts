import {
  pgTable,
  varchar,
  timestamp,
  unique,
  uniqueIndex,
  index,
  uuid,
  pgEnum,
  text,
  integer,
  boolean,
  bigint,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const audience = pgEnum("audience", ["client", "vendeur"]);
export const storeStatus = pgEnum("store_status", ["pending_review", "active", "suspended"]);
export const productStatus = pgEnum("product_status", ["draft", "pending_review", "published", "paused", "archived"]);

export const registrations = pgTable(
  "pilot_registrations",
  {
    id: uuid().primaryKey().defaultRandom(),
    email: varchar({ length: 254 }).notNull(),
    role: audience().notNull(),
    shop: varchar({ length: 100 }),
    ownerSubject: varchar("owner_subject", { length: 255 }),
    region: varchar({ length: 32 }).notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true }).defaultNow().notNull(),
    notice: varchar({ length: 32 }).notNull().default("pilote-v1"),
  },
  (t) => [unique().on(t.email, t.role), uniqueIndex("pilot_registrations_owner_subject_unique").on(t.ownerSubject)],
);

/** Seller identity is an auth-provider subject, never a client-supplied owner ID. */
export const stores = pgTable(
  "stores",
  {
    id: uuid().primaryKey().defaultRandom(),
    ownerSubject: varchar("owner_subject", { length: 255 }).notNull(),
    name: varchar({ length: 120 }).notNull(),
    slug: varchar({ length: 80 }).notNull(),
    description: text(),
    region: varchar({ length: 32 }).notNull(),
    status: storeStatus().notNull().default("pending_review"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("stores_slug_unique").on(t.slug),
    uniqueIndex("stores_owner_subject_unique").on(t.ownerSubject),
    index("stores_status_region_idx").on(t.status, t.region),
    check("stores_slug_nonempty", sql`length(trim(${t.slug})) > 0`),
    check("stores_name_nonempty", sql`length(trim(${t.name})) > 0`),
  ],
);

export const catalogCategories = pgTable(
  "catalog_categories",
  {
    id: varchar({ length: 64 }).primaryKey(),
    name: varchar({ length: 100 }).notNull(),
    slug: varchar({ length: 100 }).notNull(),
    parentId: varchar("parent_id", { length: 64 }),
    active: boolean().notNull().default(true),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("catalog_categories_slug_unique").on(t.slug),
    index("catalog_categories_parent_idx").on(t.parentId),
    check("catalog_categories_name_nonempty", sql`length(trim(${t.name})) > 0`),
  ],
);

export const products = pgTable(
  "products",
  {
    id: uuid().primaryKey().defaultRandom(),
    storeId: uuid("store_id").notNull().references(() => stores.id, { onDelete: "restrict" }),
    categoryId: varchar("category_id", { length: 64 }).notNull().references(() => catalogCategories.id, { onDelete: "restrict" }),
    title: varchar({ length: 180 }).notNull(),
    slug: varchar({ length: 180 }).notNull(),
    description: text().notNull(),
    status: productStatus().notNull().default("draft"),
    currency: varchar({ length: 3 }).notNull().default("XOF"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("products_store_slug_unique").on(t.storeId, t.slug),
    index("products_category_status_idx").on(t.categoryId, t.status),
    index("products_store_status_updated_idx").on(t.storeId, t.status, t.updatedAt),
    check("products_title_nonempty", sql`length(trim(${t.title})) > 0`),
    check("products_slug_nonempty", sql`length(trim(${t.slug})) > 0`),
    check("products_currency_xof", sql`${t.currency} = 'XOF'`),
  ],
);

export const productMedia = pgTable(
  "product_media",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    url: varchar({ length: 2048 }).notNull(),
    altText: varchar("alt_text", { length: 240 }).notNull(),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("product_media_product_order_idx").on(t.productId, t.sortOrder),
    check("product_media_url_nonempty", sql`length(trim(${t.url})) > 0`),
    check("product_media_alt_nonempty", sql`length(trim(${t.altText})) > 0`),
    check("product_media_order_nonnegative", sql`${t.sortOrder} >= 0`),
  ],
);

export const productVariants = pgTable(
  "product_variants",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    sku: varchar({ length: 80 }).notNull(),
    label: varchar({ length: 120 }),
    priceXof: bigint("price_xof", { mode: "number" }).notNull(),
    compareAtPriceXof: bigint("compare_at_price_xof", { mode: "number" }),
    stockOnHand: integer("stock_on_hand").notNull().default(0),
    reservedStock: integer("reserved_stock").notNull().default(0),
    active: boolean().notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex("product_variants_product_sku_unique").on(t.productId, sql`lower(${t.sku})`),
    index("product_variants_product_active_idx").on(t.productId, t.active),
    check("product_variants_sku_nonempty", sql`length(trim(${t.sku})) > 0`),
    check("product_variants_price_positive", sql`${t.priceXof} > 0 AND ${t.priceXof} <= 9007199254740991`),
    check("product_variants_compare_price_valid", sql`${t.compareAtPriceXof} IS NULL OR ${t.compareAtPriceXof} > ${t.priceXof}`),
    check("product_variants_stock_nonnegative", sql`${t.stockOnHand} >= 0 AND ${t.reservedStock} >= 0 AND ${t.reservedStock} <= ${t.stockOnHand}`),
  ],
);


export const productReportReason = pgEnum("product_report_reason", [
  "inappropriate_image",
  "counterfeit",
  "prohibited_item",
  "misleading_listing",
  "stolen_content",
  "other",
]);
export const productReportStatus = pgEnum("product_report_status", [
  "open",
  "reviewing",
  "actioned",
  "dismissed",
]);

/** Reports are private moderation records; reporter identity is never public. */
export const productReports = pgTable(
  "product_reports",
  {
    id: uuid().primaryKey().defaultRandom(),
    productId: uuid("product_id").notNull().references(() => products.id, { onDelete: "cascade" }),
    reporterSubject: varchar("reporter_subject", { length: 255 }).notNull(),
    reason: productReportReason().notNull(),
    details: varchar({ length: 1000 }),
    status: productReportStatus().notNull().default("open"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  },
  (t) => [
    uniqueIndex("product_reports_product_reporter_unique").on(t.productId, t.reporterSubject),
    index("product_reports_status_created_idx").on(t.status, t.createdAt),
    index("product_reports_product_status_idx").on(t.productId, t.status),
    check("product_reports_details_length", sql`${t.details} IS NULL OR length(trim(${t.details})) <= 1000`),
  ],
);


/** Immutable record of each successful administrator moderation decision. */
export const moderationAuditLog = pgTable(
  "moderation_audit_log",
  {
    id: uuid().primaryKey().defaultRandom(),
    actorSubject: varchar("actor_subject", { length: 255 }).notNull(),
    actorEmail: varchar("actor_email", { length: 254 }).notNull(),
    targetType: varchar("target_type", { length: 20 }).notNull(),
    targetId: uuid("target_id").notNull(),
    relatedTargetId: uuid("related_target_id"),
    decision: varchar({ length: 24 }).notNull(),
    previousStatus: varchar("previous_status", { length: 32 }).notNull(),
    nextStatus: varchar("next_status", { length: 32 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index("moderation_audit_target_created_idx").on(t.targetType, t.targetId, t.createdAt),
    index("moderation_audit_actor_created_idx").on(t.actorSubject, t.createdAt),
    check("moderation_audit_actor_subject_nonempty", sql`length(trim(${t.actorSubject})) > 0`),
    check("moderation_audit_actor_email_nonempty", sql`length(trim(${t.actorEmail})) > 0`),
    check("moderation_audit_target_type_valid", sql`${t.targetType} IN ('store', 'product', 'report')`),
    check("moderation_audit_decision_valid", sql`${t.decision} IN ('approve', 'reject', 'publish', 'actioned', 'dismissed')`),
    check("moderation_audit_status_nonempty", sql`length(trim(${t.previousStatus})) > 0 AND length(trim(${t.nextStatus})) > 0`),
  ],
);


/** Seller-owned delivery settings; only explicitly published profiles are exposed publicly. */
export const storeDeliveryProfiles = pgTable(
  "store_delivery_profiles",
  {
    storeId: uuid("store_id").primaryKey().references(() => stores.id, { onDelete: "cascade" }),
    deliveryModes: varchar("delivery_modes", { length: 32 }).array().notNull().default(["seller_delivery"]),
    deliveryZones: varchar("delivery_zones", { length: 80 }).array().notNull().default([]),
    feeType: varchar("fee_type", { length: 16 }).notNull().default("to_agree"),
    feeAmountXof: bigint("fee_amount_xof", { mode: "number" }),
    estimatedDelay: varchar("estimated_delay", { length: 120 }),
    instructions: varchar({ length: 500 }),
    isPublic: boolean("is_public").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    check("store_delivery_modes_valid", sql`cardinality(${t.deliveryModes}) BETWEEN 1 AND 3 AND ${t.deliveryModes} <@ ARRAY['seller_delivery','pickup','meeting_point']::varchar[]`),
    check("store_delivery_zones_valid", sql`cardinality(${t.deliveryZones}) <= 20 AND array_position(${t.deliveryZones}, '') IS NULL`),
    check("store_delivery_public_requires_zone", sql`NOT ${t.isPublic} OR cardinality(${t.deliveryZones}) > 0`),
    check("store_delivery_fee_type_valid", sql`${t.feeType} IN ('to_agree','free','fixed','quote')`),
    check("store_delivery_fee_amount_valid", sql`(${t.feeType} = 'fixed' AND ${t.feeAmountXof} IS NOT NULL AND ${t.feeAmountXof} > 0 AND ${t.feeAmountXof} <= 9007199254740991) OR (${t.feeType} <> 'fixed' AND ${t.feeAmountXof} IS NULL)`),
    check("store_delivery_delay_length", sql`${t.estimatedDelay} IS NULL OR length(trim(${t.estimatedDelay})) BETWEEN 2 AND 120`),
    check("store_delivery_instructions_length", sql`${t.instructions} IS NULL OR length(trim(${t.instructions})) <= 500`),
  ],
);
