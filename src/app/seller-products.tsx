"use client";

import { upload } from "@vercel/blob/client";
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
  store: { id: string; name: string; status: "pending_review" | "active" | "suspended"; region: string };
  items: Product[];
};

const money = (value: number | null) => value === null
  ? "Prix à renseigner"
  : new Intl.NumberFormat("fr-FR").format(value) + " FCFA";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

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
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageAlt, setImageAlt] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);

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

  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dashboard?.store.id || !imageFile) {
      setStatus("Choisissez une photo de votre produit avant de continuer.");
      return;
    }
    if (!IMAGE_TYPES.includes(imageFile.type) || imageFile.size > MAX_IMAGE_SIZE) {
      setStatus("Photo refusée : utilisez JPG, PNG ou WebP, avec une taille maximale de 5 Mo.");
      return;
    }

    setSaving(true);
    setStatus("");
    setUploadProgress(0);
    try {
      const blob = await upload(
        `seller-products/${dashboard.store.id}/${imageFile.name}`,
        imageFile,
        {
          access: "private",
          handleUploadUrl: "/api/v1/seller/product-image",
          onUploadProgress: ({ percentage }) => setUploadProgress(Math.round(percentage)),
        },
      );
      setStatus("Photo téléversée. Enregistrement du produit…");
      const response = await fetch("/api/v1/seller/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, description, categoryId, sku,
          priceXof: Number(price), stockOnHand: Number(stock),
          imagePath: blob.pathname, imageAlt,
        }),
      });
      const result = await response.json() as { ok?: boolean; message?: string; error?: string };
      if (!response.ok) {
        setStatus(result.error === "invalid_product_image"
          ? "La photo n’a pas pu être vérifiée. Sélectionnez-la à nouveau."
          : result.error === "invalid_product"
            ? "Vérifiez les champs du produit, son prix, son stock et sa photo."
            : "Le produit n’a pas pu être enregistré. Vérifiez votre candidature et réessayez.");
        return;
      }
      const successMessage = result.message ?? (dashboard.store.status === "active"
        ? "Produit publié."
        : "Produit transmis avec votre boutique pour examen.");
      setTitle(""); setDescription(""); setSku(""); setPrice(""); setStock("1");
      setImageFile(null); setImageAlt(""); setFileInputKey(value => value + 1);
      await refresh();
      setStatus(successMessage);
    } catch {
      setStatus("Le téléversement ou l’enregistrement a échoué. Vérifiez votre connexion et réessayez.");
    } finally {
      setSaving(false);
      setUploadProgress(null);
    }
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
        {dashboard.store.status === "active"
          ? "Votre boutique est approuvée : vos nouveaux produits sont publiés directement après les contrôles techniques."
          : dashboard.store.status === "suspended"
            ? "Votre boutique est suspendue. La publication de nouveaux produits est désactivée."
            : "C’est votre première publication : la boutique doit d’abord être vérifiée. Vos produits seront conservés en attente pendant cet examen."}</p>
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
        <label>Photo du produit
          <input key={fileInputKey} required type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>setImageFile(e.target.files?.[0] ?? null)} />
        </label>
        {imageFile && <p className="authNote">Photo choisie : {imageFile.name} · {(imageFile.size / (1024 * 1024)).toFixed(2)} Mo</p>}
        <label>Description de la photo<input required minLength={3} maxLength={240} value={imageAlt} onChange={e=>setImageAlt(e.target.value)} placeholder="Vue de face de l’ensemble…" /></label>
        <p className="authNote">Formats acceptés : JPG, PNG et WebP. Taille maximale : 5 Mo. La photo est envoyée directement depuis votre appareil vers le stockage sécurisé de SENSTYLE.</p>
        {uploadProgress !== null && <p className="authNote" role="status">Téléversement de la photo : {uploadProgress}%</p>}
        <button className="primary" disabled={saving || !categories.length || dashboard?.store.status === "suspended"}>{saving ? "Envoi en cours…" : dashboard?.store.status === "active" ? "Publier le produit" : "Envoyer la boutique et le produit pour examen"}</button>
      </form>
      {status && <p role="status" className="sellerProductStatus">{status}</p>}
      <div className="sellerProductList">
        <h4>Mes produits ({dashboard?.items.length ?? 0})</h4>
        {!dashboard?.items.length ? <p>Aucun produit soumis pour le moment.</p> : dashboard.items.map(item => <article key={item.id}>
          <div><strong>{item.title}</strong><small>{item.categoryName} · {money(item.priceXof)} · Stock : {item.stockOnHand ?? 0}</small></div>
          <span className="sellerProductBadge"><Clock3 size={14} /> {item.status === "published" ? "Publié" : item.status === "pending_review" ? "En examen" : item.status}</span>
        </article>)}
      </div>
      <p className="authNote"><CheckCircle2 size={15} /> Les boutiques approuvées publient directement. Les premières boutiques restent en examen avant leur ouverture au public.</p>
    </section>
  );
}
