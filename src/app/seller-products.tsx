"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Clock3, PackagePlus, RefreshCw, Store } from "lucide-react";

type Category = { id: string; name: string };
type Product = {
  id: string;
  title: string;
  status: string;
  createdAt: string;
  categoryName: string;
  priceXof: number | null;
  stockOnHand: number | null;
};
type Dashboard = {
  store: { name: string; status: "pending_review" | "active" | "suspended"; region: string };
  items: Product[];
};

const money = (value: number | null) => value === null
  ? "Prix à renseigner"
  : new Intl.NumberFormat("fr-FR").format(value) + " FCFA";

export default function SellerProducts() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("1");
  const [imageUrl, setImageUrl] = useState("");
  const [imageAlt, setImageAlt] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [dashboardResponse, categoryResponse] = await Promise.all([
        fetch("/api/v1/seller/products", { cache: "no-store" }),
        fetch("/api/v1/categories", { cache: "no-store" }),
      ]);
      if (dashboardResponse.status === 401) { setStatus("Votre session a expiré. Reconnectez-vous."); return; }
      if (!dashboardResponse.ok) { setStatus("Envoyez d’abord votre candidature vendeur pour ouvrir cet espace."); return; }
      const dashboardData = await dashboardResponse.json() as Dashboard & { ok: boolean };
      const categoryData = await categoryResponse.json() as { items?: Category[] };
      setDashboard(dashboardData);
      setCategories(categoryData.items ?? []);
      const firstCategoryId = categoryData.items?.[0]?.id;
      if (firstCategoryId) setCategoryId(current => current || firstCategoryId);
      setStatus("");
    } catch {
      setStatus("Impossible de charger votre espace vendeur. Réessayez.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setStatus("");
    try {
      const response = await fetch("/api/v1/seller/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, description, categoryId, sku,
          priceXof: Number(price), stockOnHand: Number(stock),
          imageUrl, imageAlt,
        }),
      });
      const result = await response.json() as { ok?: boolean; message?: string; error?: string };
      if (!response.ok) {
        setStatus(result.error === "invalid_product"
          ? "Vérifiez tous les champs : prix en FCFA entier, stock positif ou nul, et image en HTTPS."
          : "Le produit n’a pas pu être enregistré. Vérifiez votre candidature et réessayez.");
        return;
      }
      const successMessage = result.message ?? "Produit transmis pour examen.";
      setTitle(""); setDescription(""); setSku(""); setPrice(""); setStock("1"); setImageUrl(""); setImageAlt("");
      await refresh();
      setStatus(successMessage);
    } catch {
      setStatus("Connexion interrompue. Le produit n’a pas été confirmé.");
    } finally { setSaving(false); }
  }

  if (loading && !dashboard) return <section className="sellerProducts"><p>Chargement de votre espace vendeur…</p></section>;

  return (
    <section className="sellerProducts">
      <div className="sellerProductsHeader">
        <div><span className="eyebrow">Espace vendeur</span><h3>{dashboard?.store.name ?? "Votre boutique"}</h3></div>
        <button type="button" className="sellerRefresh" onClick={() => void refresh()} aria-label="Actualiser"><RefreshCw size={17} /></button>
      </div>
      {dashboard && <div className="sellerReviewNotice">
        <Store size={20} />
        <p><strong>{dashboard.store.status === "active" ? "Boutique active" : dashboard.store.status === "suspended" ? "Boutique suspendue" : "Boutique en cours d’examen"}</strong><br />
        {dashboard.store.status === "active" ? "Votre boutique est approuvée. Les produits restent soumis à leur propre validation." : "Vous pouvez préparer et soumettre vos produits. Rien ne sera affiché au public avant validation par SENSTYLE."}</p>
      </div>}
      <form className="register sellerProductForm" onSubmit={submit}>
        <h4><PackagePlus size={19} /> Ajouter un produit</h4>
        <label>Nom du produit<input required minLength={2} maxLength={180} value={title} onChange={e=>setTitle(e.target.value)} placeholder="Ex. Ensemble en bazin" /></label>
        <label>Description<textarea required minLength={10} maxLength={5000} rows={4} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Décrivez la matière, la coupe et les détails…" /></label>
        <label>Catégorie<select required value={categoryId} onChange={e=>setCategoryId(e.target.value)}>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <div className="sellerProductFields">
          <label>Prix (FCFA)<input required type="number" min="1" step="1" inputMode="numeric" value={price} onChange={e=>setPrice(e.target.value)} /></label>
          <label>Stock disponible<input required type="number" min="0" max="1000000" step="1" inputMode="numeric" value={stock} onChange={e=>setStock(e.target.value)} /></label>
        </div>
        <label>Référence / SKU<input required minLength={2} maxLength={80} value={sku} onChange={e=>setSku(e.target.value)} placeholder="EX-001" /></label>
        <label>Adresse HTTPS de la photo<input required type="url" value={imageUrl} onChange={e=>setImageUrl(e.target.value)} placeholder="https://…" /></label>
        <label>Description de la photo<input required minLength={3} maxLength={240} value={imageAlt} onChange={e=>setImageAlt(e.target.value)} placeholder="Vue de face de l’ensemble…" /></label>
        <p className="authNote">Pour ce premier test, ajoutez une image déjà hébergée avec une adresse HTTPS. Le téléversement direct de photos sera ajouté séparément.</p>
        <button className="primary" disabled={saving || !categories.length}>{saving ? "Envoi…" : "Soumettre le produit pour examen"}</button>
      </form>
      {status && <p role="status" className="sellerProductStatus">{status}</p>}
      <div className="sellerProductList">
        <h4>Mes produits ({dashboard?.items.length ?? 0})</h4>
        {!dashboard?.items.length ? <p>Aucun produit soumis pour le moment.</p> : dashboard.items.map(item => <article key={item.id}>
          <div><strong>{item.title}</strong><small>{item.categoryName} · {money(item.priceXof)} · Stock : {item.stockOnHand ?? 0}</small></div>
          <span className="sellerProductBadge"><Clock3 size={14} /> {item.status === "pending_review" ? "En examen" : item.status}</span>
        </article>)}
      </div>
      <p className="authNote"><CheckCircle2 size={15} /> Aucun produit de test n’est publié automatiquement. Les validations de la boutique et du produit restent nécessaires.</p>
    </section>
  );
}
