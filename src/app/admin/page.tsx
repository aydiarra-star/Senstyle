import { redirect } from "next/navigation";
import { getSenstyleAdmin } from "@/lib/auth/admin";
import AdminDashboard from "./admin-dashboard";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const admin = await getSenstyleAdmin();
  if (!admin) redirect("/connexion?next=%2Fadmin");
  return <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
    <div className="mb-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-neutral-500">SENSTYLE · Administration</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Centre de modération</h1>
      <p className="mt-2 max-w-2xl text-sm text-neutral-600">Examine les boutiques, les produits et les signalements. Chaque publication reste soumise à une décision explicite.</p>
    </div>
    <AdminDashboard />
  </main>;
}
