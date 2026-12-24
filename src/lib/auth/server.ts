import { createNeonAuth } from "@neon/auth/next/server";

// Vercel must always receive real Preview/Production credentials. The fallback
// exists only for isolated CI builds, which never execute authenticated routes.
const onVercel = process.env.VERCEL === "1";
const baseUrl = process.env.NEON_AUTH_BASE_URL ?? (onVercel ? "" : "https://auth.invalid/senstyle/auth");
const cookieSecret = process.env.NEON_AUTH_COOKIE_SECRET ?? (onVercel ? "" : "senstyle-ci-only-cookie-secret-not-for-runtime");

if (!baseUrl || !cookieSecret) {
  throw new Error("SENSTYLE auth requires NEON_AUTH_BASE_URL and NEON_AUTH_COOKIE_SECRET.");
}

export const auth = createNeonAuth({
  baseUrl,
  cookies: { secret: cookieSecret },
});
