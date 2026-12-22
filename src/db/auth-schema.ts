import { bigint, boolean, index, integer, pgSchema, text, timestamp, uuid } from "drizzle-orm/pg-core";

/** Identitäten (Better Auth). Eigenes PG-Schema, nur für die Rolle crm_auth zugänglich – die App-Rolle sieht keine Passworthashes. */
export const authSchema = pgSchema("auth");
const at = (n: string) => timestamp(n, { withTimezone: true });

export const user = authSchema.table("user", {
  id: uuid("id").primaryKey().defaultRandom(), name: text("name").notNull(), email: text("email").notNull().unique(), emailVerified: boolean("email_verified").notNull().default(false), image: text("image"),
  createdAt: at("created_at").notNull().defaultNow(), updatedAt: at("updated_at").notNull().defaultNow(), twoFactorEnabled: boolean("two_factor_enabled").default(false),
});
export const session = authSchema.table("session", {
  id: uuid("id").primaryKey().defaultRandom(), expiresAt: at("expires_at").notNull(), token: text("token").notNull().unique(), createdAt: at("created_at").notNull().defaultNow(), updatedAt: at("updated_at").notNull().defaultNow(), ipAddress: text("ip_address"), userAgent: text("user_agent"),
  userId: uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
}, (t) => [index().on(t.userId)]);
export const account = authSchema.table("account", {
  id: uuid("id").primaryKey().defaultRandom(), accountId: text("account_id").notNull(), providerId: text("provider_id").notNull(), userId: uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" }), accessToken: text("access_token"), refreshToken: text("refresh_token"), idToken: text("id_token"), accessTokenExpiresAt: at("access_token_expires_at"), refreshTokenExpiresAt: at("refresh_token_expires_at"), scope: text("scope"), password: text("password"), createdAt: at("created_at").notNull().defaultNow(), updatedAt: at("updated_at").notNull().defaultNow(),
}, (t) => [index().on(t.userId)]);
export const verification = authSchema.table("verification", { id: uuid("id").primaryKey().defaultRandom(), identifier: text("identifier").notNull(), value: text("value").notNull(), expiresAt: at("expires_at").notNull(), createdAt: at("created_at").defaultNow(), updatedAt: at("updated_at").defaultNow() }, (t) => [index().on(t.identifier)]);
export const twoFactor = authSchema.table("two_factor", { id: uuid("id").primaryKey().defaultRandom(), secret: text("secret").notNull(), backupCodes: text("backup_codes").notNull(), userId: uuid("user_id").notNull().references(() => user.id, { onDelete: "cascade" }), verified: boolean("verified").default(true), failedVerificationCount: integer("failed_verification_count").default(0), lockedUntil: at("locked_until") });
export const rateLimit = authSchema.table("rate_limit", { id: uuid("id").primaryKey().defaultRandom(), key: text("key").notNull().unique(), count: integer("count").notNull(), lastRequest: bigint("last_request", { mode: "number" }).notNull() });
