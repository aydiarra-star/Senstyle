"use client";

import { upload } from "@vercel/blob/client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, Clock3, PackagePlus, RefreshCw, Store, X } from "lucide-react";
import { SELLER_DELIVERY_GUIDANCE } from "@/modules/delivery";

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
type DeliveryProfile = {
  deliveryModes: ("seller_delivery" | "pickup" | "meeting_point")[];
  deliveryZones: string[];
  feeType: "to_agree" | "free" | "fixed" | "quote";
  feeAmountXof: number | null;
  estimatedDelay: string | null;
  instructions: string | null;
  isPublic: boolean;
};
type Dashboard = {
  store: { id: string; name: string; status: "pending_review" | "active" | "suspended"; region: string };
  items: Product[];
};

const money = (value: number | null) => value === null
  ? "Prix à renseigner"
  : new Intl.NumberFormat("fr-FR").format(value) + " FCFA";

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_PRODUCT_IMAGES = 8;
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
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imageAlt, setImageAlt] = useState("");
  const [fileInputKey, setFileInputKey] = useState(0);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  const [deliveryModes, setDeliveryModes] = useState<DeliveryProfile["deliveryModes"]>(["seller_delivery"]);
  const [deliveryZones, setDeliveryZones] = useState("");
  const [deliveryFeeType, setDeliveryFeeType] = useState<DeliveryProfile["feeType"]>("to_agree");
  const [deliveryFeeAmount, setDeliveryFeeAmount] = useState("");
  const [deliveryDelay, setDeliveryDelay] = useState("");
  const [deliveryInstructions, setDeliveryInstructions] = useState("");
  const [deliveryPublic, setDeliveryPublic] = useState(false);
  const [deliverySaving, setDeliverySaving] = useState(false);
  const [deliveryStatus, setDeliveryStatus] = useState("");

  useEffect(() => () => previews.forEach(url => URL.revokeObjectURL(url)), [previews]);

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
      // The products endpoint initializes a first-time seller store; fetch its delivery profile afterwards.
      const deliveryResponse = await fetch("/api/v1/seller/delivery", { cache: "no-store" });
      if (deliveryResponse.ok) {
        const deliveryData = await deliveryResponse.json() as { profile?: DeliveryProfile | null };
        const profile = deliveryData.profile;
        if (profile) {
          setDeliveryModes(profile.deliveryModes);
          setDeliveryZones(profile.deliveryZones.join(", "));
          setDeliveryFeeType(profile.feeType);
          setDeliveryFeeAmount(profile.feeAmountXof === null ? "" : String(profile.feeAmountXof));
          setDeliveryDelay(profile.estimatedDelay ?? "");
          setDeliveryInstructions(profile.instructions ?? "");
          setDeliveryPublic(profile.isPublic);
        }
      } else {
        const deliveryError = await deliveryResponse.json().catch(() => null) as { error?: string } | null;
        if (deliveryError?.error === "delivery_profile_migration_pending") {
          setDeliveryStatus("Les réglages de livraison sont préparés. Leur enregistrement sera activé après la migration de la base de préproduction.");
        }
      }
      const firstCategoryId = categoryData.items?.[0]?.id;
      if (firstCategoryId) setCategoryId(current => current || firstCategoryId);
      setStatus("");
    } catch {
      setStatus("Impossible de charger votre espace vendeur. Réessayez.");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void Promise.resolve().then(refresh); }, [refresh]);

  async function saveDeliveryProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const zones = deliveryZones.split(",").map((zone) => zone.trim()).filter(Boolean);
    if (!deliveryModes.length) { setDeliveryStatus("Choisissez au moins un mode de remise."); return; }
    if (deliveryPublic && !zones.length) { setDeliveryStatus("Ajoutez au moins une zone réellement desservie avant de publier ces informations."); return; }
    const feeAmount = deliveryFeeType === "fixed" ? Number(deliveryFeeAmount) : null;
    if (deliveryFeeType === "fixed" && (!Number.isSafeInteger(feeAmount) || feeAmount === null || feeAmount <= 0)) {
      setDeliveryStatus("Saisissez des frais fixes valides en FCFA."); return;
    }
    setDeliverySaving(true);
    setDeliveryStatus("");
    try {
      const response = await fetch("/api/v1/seller/delivery", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryModes, deliveryZones: zones, feeType: deliveryFeeType,
          feeAmountXof: feeAmount, estimatedDelay: deliveryDelay.trim() || null,
          instructions: deliveryInstructions.trim() || null, isPublic: deliveryPublic,
        }),
      });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setDeliveryStatus(result.error === "delivery_profile_migration_pending"
          ? "Les réglages de livraison attendent encore l'activation de la table en préproduction. Aucune information n'a été enregistrée."
          : result.error === "invalid_delivery_profile"
            ? "Vérifiez les zones, les frais et les informations de livraison."
          : result.error === "store_suspended"
            ? "La boutique est suspendue : les réglages ne peuvent pas être modifiés."
            : "Les informations n’ont pas pu être enregistrées. Réessayez.");
        return;
      }
      setDeliveryStatus(deliveryPublic
        ? "Profil enregistré et publié sur vos fiches produits."
        : "Profil enregistré. Il reste privé et n’est pas affiché aux clients.");
    } catch {
      setDeliveryStatus("Connexion indisponible. Vos informations n’ont pas été enregistrées.");
    } finally { setDeliverySaving(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!dashboard?.store.id || imageFiles.length === 0) {
      setStatus("Choisissez au moins une photo de votre produit avant de continuer.");
      return;
    }
    if (imageFiles.length > MAX_PRODUCT_IMAGES) {
      setStatus(`Vous pouvez ajouter jusqu’à ${MAX_PRODUCT_IMAGES} photos par produit.`);
      return;
    }
    const invalidFile = imageFiles.find(file => !IMAGE_TYPES.includes(file.type) || file.size > MAX_IMAGE_SIZE || file.size === 0);
    if (invalidFile) {
      setStatus(`Photo refusée : ${invalidFile.name}. Utilisez JPG, PNG ou WebP, avec une taille maximale de 5 Mo par photo.`);
      return;
    }

    setSaving(true);
    setStatus("");
    setUploadProgress(0);
    try {
      const uploaded = [];
      for (let index = 0; index < imageFiles.length; index += 1) {
        const file = imageFiles[index];
        const blob = await upload(
          `seller-products/${dashboard.store.id}/${file.name}`,
          file,
          {
            access: "private",
            handleUploadUrl: "/api/v1/seller/product-image",
            onUploadProgress: ({ percentage }) => {
              const completed = index * 100;
              setUploadProgress(Math.round((completed + percentage) / imageFiles.length));
            },
          },
        );
        uploaded.push({ imagePath: blob.pathname, imageAlt });
      }
      setStatus("Photos téléversées. Enregistrement du produit…");
      const response = await fetch("/api/v1/seller/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title, description, categoryId, sku,
          priceXof: Number(price), stockOnHand: Number(stock),
          images: uploaded,
        }),
      });
      const result = await response.json() as { ok?: boolean; message?: string; error?: string };
      if (!response.ok) {
        setStatus(result.error === "invalid_product_image"
          ? "Une ou plusieurs photos n’ont pas pu être vérifiées. Sélectionnez-les à nouveau."
          : result.error === "invalid_product"
            ? "Vérifiez les champs du produit, son prix, son stock et ses photos."
            : "Le produit n’a pas pu être enregistré. Vérifiez votre candidature et réessayez.");
        return;
      }
      const successMessage = result.message ?? "Produit enregistré pour examen.";
      setTitle(""); setDescription(""); setSku(""); setPrice(""); setStock("1");
      setImageFiles([]); setImageAlt(""); setFileInputKey(value => value + 1);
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
          ? "Votre boutique est approuvée. Chaque nouveau produit reste soumis à la vérification de l’équipe avant publication."
          : dashboard.store.status === "suspended"
            ? "Votre boutique est suspendue. La publication de nouveaux produits est désactivée."
            : "C’est votre première publication : la boutique doit d’abord être vérifiée. Vos produits seront conservés en attente pendant cet examen."}</p>
      </div>}
      <div className="sellerReviewNotice"><Store size={20} /><p><strong>Livraison en libre-service</strong><br />{SELLER_DELIVERY_GUIDANCE}</p></div>
      <form className="register sellerDeliveryForm" onSubmit={saveDeliveryProfile}>
        <h4>Mes conditions de livraison</h4>
        <p className="authNote">Vous organisez vous-même la livraison. Indiquez uniquement les zones que vous desservez réellement. Les clients conviendront avec vous des modalités avant toute commande.</p>
        <fieldset>
          <legend>Modes de remise proposés</legend>
          {([
            ["seller_delivery", "Livraison par ma boutique"],
            ["pickup", "Retrait auprès de ma boutique"],
            ["meeting_point", "Remise à un point de rendez-vous"],
          ] as const).map(([value, label]) => (
            <label className="agree" key={value}>
              <input type="checkbox" checked={deliveryModes.includes(value)} onChange={(event) => {
                setDeliveryModes((current) => event.target.checked
                  ? [...current, value]
                  : current.filter((mode) => mode !== value));
              }} />
              {label}
            </label>
          ))}
        </fieldset>
        <label>Zones desservies (séparez les zones par des virgules)
          <input value={deliveryZones} onChange={(event) => setDeliveryZones(event.target.value)} maxLength={1200} placeholder="Ex. Dakar-Plateau, Médina, Pikine" />
        </label>
        <label>Frais de remise / livraison
          <select value={deliveryFeeType} onChange={(event) => setDeliveryFeeType(event.target.value as DeliveryProfile["feeType"])}>
            <option value="to_agree">À convenir avec le client</option>
            <option value="free">Gratuit</option>
            <option value="fixed">Montant fixe</option>
            <option value="quote">Sur devis selon la zone</option>
          </select>
        </label>
        {deliveryFeeType === "fixed" && <label>Montant fixe (FCFA)
          <input type="number" min="1" max="9007199254740991" step="1" inputMode="numeric" required value={deliveryFeeAmount} onChange={(event) => setDeliveryFeeAmount(event.target.value)} />
        </label>}
        <label>Délai habituel annoncé (facultatif)
          <input maxLength={120} value={deliveryDelay} onChange={(event) => setDeliveryDelay(event.target.value)} placeholder="Ex. À confirmer avec le client" />
        </label>
        <label>Précisions pour les clients (facultatif)
          <textarea rows={3} maxLength={500} value={deliveryInstructions} onChange={(event) => setDeliveryInstructions(event.target.value)} placeholder="Précisez les conditions de remise, sans communiquer de données personnelles." />
        </label>
        <label className="agree">
          <input type="checkbox" checked={deliveryPublic} onChange={(event) => setDeliveryPublic(event.target.checked)} />
          Afficher ces informations sur mes fiches produits publiques
        </label>
        <p className="authNote">Vous pouvez enregistrer le profil sans le publier. Aucun contact personnel n’est affiché ici. Les frais fixes et délais publiés doivent être réellement applicables.</p>
        <button className="primary" type="submit" disabled={deliverySaving || dashboard?.store.status === "suspended"}>
          {deliverySaving ? "Enregistrement…" : "Enregistrer mes conditions"}
        </button>
        {deliveryStatus && <p role="status">{deliveryStatus}</p>}
      </form>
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
        <label>Photos du produit (1 à {MAX_PRODUCT_IMAGES})
          <input
            key={fileInputKey}
            required
            type="file"
            multiple
            accept="image/jpeg,image/png,image/webp"
            onChange={e => {
              const files = Array.from(e.target.files ?? []);
              setImageFiles(files);
              setPreviews(files.map(file => URL.createObjectURL(file)));
            }}
          />
        </label>
        {imageFiles.length > 0 && <div className="sellerImagePreview" aria-label="Aperçu des photos sélectionnées">
          {imageFiles.map((file, index) => <div className="sellerImagePreviewItem" key={`${file.name}-${file.lastModified}-${index}`}>
            <img src={previews[index]} alt={`Aperçu ${index + 1} : ${file.name}`} />
            <span>{file.name} · {(file.size / (1024 * 1024)).toFixed(2)} Mo</span>
            <button type="button" aria-label={`Retirer ${file.name}`} disabled={saving} onClick={() => {
              setImageFiles(current => current.filter((_, itemIndex) => itemIndex !== index));
              setPreviews(current => current.filter((_, itemIndex) => itemIndex !== index));
            }}><X size={15} /></button>
          </div>)}
        </div>}
        <label>Description des photos<input required minLength={3} maxLength={240} value={imageAlt} onChange={e=>setImageAlt(e.target.value)} placeholder="Ex. Vue de face et détails du tissu…" /></label>
        <p className="authNote">Formats acceptés : JPG, PNG et WebP. Taille maximale : 5 Mo par photo, jusqu’à {MAX_PRODUCT_IMAGES} photos. Les images sont envoyées directement depuis votre appareil vers le stockage sécurisé de SENSTYLE.</p>
        {uploadProgress !== null && <p className="authNote" role="status">Téléversement des photos : {uploadProgress}%</p>}
        <button className="primary" disabled={saving || !categories.length || dashboard?.store.status === "suspended"}>{saving ? "Envoi en cours…" : "Enregistrer le produit pour examen"}</button>
      </form>
      {status && <p role="status" className="sellerProductStatus">{status}</p>}
      <div className="sellerProductList">
        <h4>Mes produits ({dashboard?.items.length ?? 0})</h4>
        {!dashboard?.items.length ? <p>Aucun produit soumis pour le moment.</p> : dashboard.items.map(item => <article key={item.id}>
          <div><strong>{item.title}</strong><small>{item.categoryName} · {money(item.priceXof)} · Stock : {item.stockOnHand ?? 0}</small></div>
          <span className="sellerProductBadge"><Clock3 size={14} /> {item.status === "published" ? "Publié" : item.status === "pending_review" ? "En examen" : item.status}</span>
        </article>)}
      </div>
      <p className="authNote"><CheckCircle2 size={15} /> Chaque nouveau produit est soumis à examen avant publication. Aucun produit n’est publié automatiquement par son formulaire de création.</p>
    </section>
  );
}
