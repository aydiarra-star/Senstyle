"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

type ReviewData = {
  pendingStores: Array<{ id: string; name: string; region: string; createdAt: string; applicantEmail: string | null }>;
  pendingProducts: Array<{ id: string; title: string; description: string; createdAt: string; storeName: string; storeStatus: string; mediaUrl: string | null; mediaAlt: string | null; priceXof: number | null; stock: number | null }>;
  openReports: Array<{ id: string; productId: string; title: string; storeName: string; reason: string; details: string | null; createdAt: string; status: string }>;
};

export default function AdminDashboard() {
  const [data, setData] = useState<ReviewData | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");

  const refresh = useCallback(async () => {
    try {
      const response = await fetch("/api/v1/admin/reviews", { cache: "no-store" });
      const result = await response.json();
      if (!response.ok || !result.ok) { setError("Impossible de charger les dossiers. Vérifie ton accès administrateur et réessaie."); return; }
      setError("");
      setData(result);
    } catch { setError("Impossible de joindre le serveur. Réessaie."); }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/v1/admin/reviews", { cache: "no-store" })
      .then(async (response) => ({ response, result: await response.json() }))
      .then(({ response, result }) => {
        if (!active) return;
        if (!response.ok || !result.ok) setError("Impossible de charger les dossiers. Vérifie ton accès administrateur et réessaie.");
        else { setError(""); setData(result); }
      })
      .catch(() => { if (active) setError("Impossible de joindre le serveur. Réessaie."); });
    return () => { active = false; };
  }, []);

  async function decide(targetType: "store" | "product" | "report", targetId: string, decision: string) {
    const key = targetType + targetId;
    setBusy(key); setMessage(""); setError("");
    try {
      const response = await fetch("/api/v1/admin/decision", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetType, targetId, decision }),
      });
      const result = await response.json();
      if (!response.ok || !result.ok) throw new Error(result.error || "decision_failed");
      setMessage(result.message || "Décision enregistrée.");
      await refresh();
    } catch { setError("La décision n'a pas pu être enregistrée. Réessaie."); }
    finally { setBusy(""); }
  }

  return <div className="space-y-8">
    {message && <p role="status" className="rounded-xl border border-neutral-200 p-3 text-sm">{message}</p>}
    {error && <p role="alert" className="rounded-xl border border-red-200 p-3 text-sm text-red-700">{error}</p>}
    {!data && !error && <p className="text-sm text-neutral-500">Chargement des dossiers…</p>}
    {data && <>
      <section>
        <h2 className="text-xl font-semibold">Boutiques à valider ({data.pendingStores.length})</h2>
        <div className="mt-3 grid gap-3">
          {data.pendingStores.map((store) => <article key={store.id} className="rounded-2xl border border-neutral-200 p-4">
            <h3 className="font-semibold">{store.name}</h3>
            <p className="mt-1 text-sm text-neutral-600">{store.region} · {store.applicantEmail || "E-mail candidat indisponible"}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button disabled={!!busy} onClick={() => void decide("store", store.id, "approve")} className="rounded-full bg-black px-4 py-2 text-sm text-white disabled:opacity-50">Approuver la boutique</button>
              <button disabled={!!busy} onClick={() => void decide("store", store.id, "reject")} className="rounded-full border border-neutral-300 px-4 py-2 text-sm disabled:opacity-50">Refuser</button>
            </div>
          </article>)}
          {!data.pendingStores.length && <p className="text-sm text-neutral-500">Aucune boutique en attente.</p>}
        </div>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Produits en examen ({data.pendingProducts.length})</h2>
        <div className="mt-3 grid gap-3">
          {data.pendingProducts.map((product) => <article key={product.id} className="rounded-2xl border border-neutral-200 p-4">
            <h3 className="font-semibold">{product.title}</h3>
            {product.mediaUrl && <Image src={product.mediaUrl} alt={product.mediaAlt || `Photo de ${product.title}`} width={720} height={480} className="mt-3 max-h-64 w-auto rounded-xl border border-neutral-200 object-contain" />}
            <p className="mt-1 text-sm text-neutral-600">{product.storeName} · {product.priceXof?.toLocaleString("fr-FR") || "Prix à vérifier"} FCFA · Stock : {product.stock ?? "—"}</p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-neutral-700">{product.description}</p>
            <p className="mt-2 text-xs text-neutral-500">{product.storeStatus === "active" ? "Boutique approuvée" : "Boutique non encore approuvée — valider la boutique avant publication."}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button disabled={!!busy || product.storeStatus !== "active"} onClick={() => void decide("product", product.id, "publish")} className="rounded-full bg-black px-4 py-2 text-sm text-white disabled:opacity-40">Approuver et publier</button>
              <button disabled={!!busy} onClick={() => void decide("product", product.id, "reject")} className="rounded-full border border-neutral-300 px-4 py-2 text-sm disabled:opacity-50">Refuser et archiver</button>
            </div>
          </article>)}
          {!data.pendingProducts.length && <p className="text-sm text-neutral-500">Aucun produit en attente.</p>}
        </div>
      </section>
      <section>
        <h2 className="text-xl font-semibold">Signalements ({data.openReports.length})</h2>
        <div className="mt-3 grid gap-3">
          {data.openReports.map((report) => <article key={report.id} className="rounded-2xl border border-neutral-200 p-4">
            <h3 className="font-semibold">{report.title} · {report.storeName}</h3>
            <p className="mt-1 text-sm text-neutral-600">Motif : {report.reason}</p>
            {report.details && <p className="mt-2 text-sm">{report.details}</p>}
            <div className="mt-4 flex flex-wrap gap-2">
              <button disabled={!!busy} onClick={() => void decide("report", report.id, "actioned")} className="rounded-full bg-black px-4 py-2 text-sm text-white disabled:opacity-50">Traiter le signalement</button>
              <button disabled={!!busy} onClick={() => void decide("report", report.id, "dismissed")} className="rounded-full border border-neutral-300 px-4 py-2 text-sm disabled:opacity-50">Classer sans suite</button>
            </div>
          </article>)}
          {!data.openReports.length && <p className="text-sm text-neutral-500">Aucun signalement ouvert.</p>}
        </div>
      </section>
      <button onClick={() => void refresh()} className="rounded-full border border-neutral-300 px-4 py-2 text-sm">Actualiser les dossiers</button>
    </>}
  </div>;
}
