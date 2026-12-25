import { auth } from "@/lib/auth/server";

export async function getSenstyleAdmin() {
  const { data } = await auth.getSession();
  const user = data?.user;
  if (!user?.id || user.emailVerified !== true || typeof user.email !== "string") return null;

  const allowed = (process.env.SENSTYLE_ADMIN_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
  if (!allowed.includes(user.email.trim().toLowerCase())) return null;

  return { id: user.id, email: user.email };
}
