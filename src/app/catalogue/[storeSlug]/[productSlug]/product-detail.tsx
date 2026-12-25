"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { ChevronRight, Store, ShoppingBag, Flag } from "lucide-react";
import { addCartLine, type CartLine, validateCartLine } from "@/modules/cart";
import { MARKETPLACE_DELIVERY_NOTICE } from "@/modules/delivery";
import {
  formatXof,
  parsePublicCataloguePage,
  type PublicCatalogueItem,
  type PublicCatalogueVariant,
} from "@/modules/catalogue-view";

export default function ProductDetail({
  storeSlug,
  productSlug,
}: {
  storeSlug: string;
  productSlug: string;
}) {
  const [item, setItem] = useState<PublicCatalogueItem | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState("");
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const [cartMessage, setCartMessage] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState("inappropriate_image");
  const [reportDetails, setReportDetails] = useState("");
  const [reportStatus, setReportStatus] = useState("");
  const [reportSubmitting, setReportSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch(
      `/api/v1/catalogue/${encodeURIComponent(storeSlug)}/${encodeURIComponent(productSlug)}`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        if (response.status === 404) return null;
        if (!response.ok) throw new Error("catalogue_unavailable");
        return response.json();
      })
      .then((payload: unknown) => {
        if (payload === null) {
          setItem(null);
          setUnavailable(false);
          return;
        }
        if (!payload || typeof payload !== "object" || !("item" in payload)) {
          throw new Error("invalid_catalogue_response");
        }
        const parsed = parsePublicCataloguePage({
          ok: true,
          items: [payload.item],
          page: 1,
          limit: 1,
          hasMore: false,
        });
        if (!parsed || parsed.items.length !== 1) {
          throw new Error("invalid_catalogue_response");
        }
        const product = parsed.items[0];
        setItem(product);
        const firstAvailable = product.variants.find((variant) => variant.inStock);
        setSelectedVariantId(firstAvailable?.id ?? "");
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setUnavailable(true);
        setItem(null);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [storeSlug, productSlug]);

  const selected: PublicCatalogueVariant | undefined =
    item?.variants.find((variant) => variant.id === selectedVariantId);

  if (loading) {
    return <main className="productState" role="status"><p>Chargement de l’article…</p></main>;
  }

  if (unavailable) {
    return (
      <main className="productState">
        <h1>Article momentanément indisponible</h1>
        <p>La fiche ne peut pas être chargée pour le moment.</p>
        <Link href="/">Retour à SENSTYLE</Link>
      </main>
    );
  }

  if (!item) {
    return (
      <main className="productState">
        <h1>Article introuvable</h1>
        <p>Cet article n’est pas publié ou n’est plus disponible dans le catalogue.</p>
        <Link href="/">Retour au catalogue</Link>
      </main>
    );
  }

  const currentItem = item;
  const availableVariants = currentItem.variants.filter((variant) => variant.inStock);
  function addToCart() {
    if (!selected || !selected.inStock) return;
    const line: CartLine = { productId: currentItem.id, productSlug: currentItem.slug, productTitle: currentItem.title, storeId: currentItem.store.slug, storeName: currentItem.store.name, variantId: selected.id, variantLabel: selected.label || "Standard", unitPriceXof: selected.priceXof, quantity: 1 };
    if (validateCartLine(line).length) { setCartMessage("Cette variante ne peut pas être ajoutée au panier."); return; }
    try {
      const raw = localStorage.getItem("sen-cart");
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const current = Array.isArray(parsed) ? parsed.filter((entry): entry is CartLine => validateCartLine(entry).length === 0) : [];
      localStorage.setItem("sen-cart", JSON.stringify(addCartLine(current, line)));
      window.dispatchEvent(new Event("sen-cart-updated"));
      setCartMessage("Article ajouté à votre panier sur cet appareil.");
    } catch { setCartMessage("Le panier local est indisponible. Vérifiez les réglages de votre navigateur."); }
  }

  return (
    <main className="productDetail">
      <nav className="productBreadcrumbs" aria-label="Fil d’Ariane">
        <Link href="/">Accueil</Link>
        <ChevronRight size={14} aria-hidden="true" />
        <span>{item.category.name}</span>
        <ChevronRight size={14} aria-hidden="true" />
        <span aria-current="page">{item.title}</span>
      </nav>
      <div className="productDetailGrid">
        <div className="productGallery" aria-label="Photos de l’article">
          {item.media.length ? item.media.map((media, index) => (
            <figure key={media.url + index}>
              <Image
                src={media.url}
                alt={media.altText}
                width={900}
                height={1100}
                unoptimized
                priority={index === 0}
                sizes="(max-width: 760px) 46vw, 35vw"
              />
            </figure>
          )) : (
            <div className="productGalleryEmpty">
              <Store aria-hidden="true" />
              <span>Visuel non fourni par la boutique</span>
            </div>
          )}
        </div>
        <section className="productInfo" aria-labelledby="product-title">
          <div className="eyebrow">{item.category.name}</div>
          <h1 id="product-title">{item.title}</h1>
          <p className="productStore">Proposé par {item.store.name}</p>
          <section className="productDeliveryNotice" aria-label="Conditions de livraison de la boutique">
            <strong>Livraison organisée par {item.store.name}</strong>
            {item.delivery ? (
              <>
                <p>Modes de remise : {item.delivery.deliveryModes.map((mode) =>
                  mode === "seller_delivery" ? "livraison par la boutique" :
                  mode === "pickup" ? "retrait auprès de la boutique" : "point de rendez-vous"
                ).join(" · ")}.</p>
                <p>Zones desservies : {item.delivery.deliveryZones.join(", ")}.</p>
                <p>Frais : {item.delivery.feeType === "free" ? "gratuits" :
                  item.delivery.feeType === "fixed" && item.delivery.feeAmountXof !== null
                    ? formatXof(item.delivery.feeAmountXof)
                    : item.delivery.feeType === "quote" ? "sur devis selon la zone" : "à convenir avec le vendeur"}.</p>
                {item.delivery.estimatedDelay && <p>Délai annoncé par la boutique : {item.delivery.estimatedDelay}.</p>}
                {item.delivery.instructions && <p>{item.delivery.instructions}</p>}
              </>
            ) : <p>{MARKETPLACE_DELIVERY_NOTICE}</p>}
            <p>Les conditions sont à confirmer directement avec la boutique avant toute commande. SENSTYLE ne réalise pas le transport.</p>
          </section>
          <p className="productDescription">{item.description}</p>
          {selected ? (
            <>
              <strong className="productPrice">{formatXof(selected.priceXof)}</strong>
              <span className="productPriceNote">Prix affiché par la boutique, en FCFA.</span>
            </>
          ) : (
            <strong className="productPrice">Prix indisponible</strong>
          )}
          <h2 className="productVariantTitle">Choisir une variante</h2>
          {availableVariants.length ? (
            <div className="productVariantList" role="group" aria-label="Variantes disponibles">
              {item.variants.map((variant) => (
                <button
                  type="button"
                  key={variant.id}
                  disabled={!variant.inStock}
                  aria-pressed={selectedVariantId === variant.id}
                  onClick={() => setSelectedVariantId(variant.id)}
                >
                  {variant.label || "Standard"}
                </button>
              ))}
            </div>
          ) : (
            <p>Aucune variante n’est actuellement disponible.</p>
          )}
          <button className="productAddToCart" type="button" disabled={!selected || !selected.inStock} onClick={addToCart}><ShoppingBag size={18} aria-hidden="true" /> Ajouter au panier</button>
          {cartMessage && <p className="productCartMessage" role="status">{cartMessage}</p>}
          <span className="productAvailability">
            {selected ? "Cette variante est indiquée disponible par la boutique." : "Disponibilité non confirmée."}
          </span>
          <div className="productPrelaunch">
            Votre panier est une liste locale de préparation. SENSTYLE est en préouverture : aucune commande ni aucun paiement ne sont encore ouverts.
          </div>
        </section>
      </div>
    </main>
  );
}
