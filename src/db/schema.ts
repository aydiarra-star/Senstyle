import {
  pgTable,
  varchar,
  timestamp,
  unique,
  uuid,
  pgEnum,
} from "drizzle-orm/pg-core";

export const audience = pgEnum("audience", ["client", "vendeur"]);
export const registrations = pgTable(
  "pilot_registrations",
  {
    id: uuid().primaryKey().defaultRandom(),
    email: varchar({ length: 254 }).notNull(),
    role: audience().notNull(),
    shop: varchar({ length: 100 }),
    region: varchar({ length: 32 }).notNull(),
    consentAt: timestamp("consent_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    notice: varchar({ length: 32 }).notNull().default("pilote-v1"),
  },
  (t) => [unique().on(t.email, t.role)],
);
