"use client";
import { useState, useRef, useEffect, FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  MapPin,
  Store,
  Truck,
  CircleHelp,
  Search,
  UserRound,
  Heart,
  ShoppingBag,
  Menu,
  Sparkles,
  X,
  Check,
  Plus,
  ArrowUpRight,
} from "lucide-react";
import { categories, slides, search } from "@/modules/collection";
import { regions } from "@/modules/pilot";
import { getSearchSuggestions, normalizeSearchHistory } from "@/modules/search";
import { formatXof } from "@/modules/catalogue-view";
import { getCartDisplayTotal, groupCartByStore, setCartLineQuantity, removeCartLine, validateCartLine, type CartLine } from "@/modules/cart";
import LiveCatalogue from "@/app/catalogue-preview";
import SellerAccount from "@/app/seller-account";
import { navigationCategoryIds, menuCategoryIds } from "@/modules/storefront-navigation";
import { MARKETPLACE_DELIVERY_NOTICE } from "@/modules/delivery";

const titles = {
  menu: "Toutes les catégories",
  search: "Recherche",
  collection: "Collection de saison",
  favorites: "Mes favoris",
  bag: "Mon panier",
  client: "Mon compte",
  vendeur: "Créer un compte vendeur",
  location: "Ma région",
  help: "Centre d’aide",
  privacy: "Confidentialité",
};
type Panel = keyof typeof titles | number;
const image = (i: number) => i === 6 ? "/univers-6.svg" : i === 7 ? "/univers-7.svg" : `/univers-${i}.jpg`;
function Brand({ refreshOnClick = false }: { refreshOnClick?: boolean }) {
  return (
    <Link
      className="brand"
      href="/"
      aria-label="Senstyle, accueil"
      onClick={refreshOnClick ? (event) => {
        event.preventDefault();
        window.location.reload();
      } : undefined}
    >
      SENSTYLE<span>.</span>
    </Link>
  );
}
function WaitlistRegistration({
  role,
  region,
}: {
  role: "client" | "vendeur";
  region: string;
}) {
  const seller = role === "vendeur";
  const [status, setStatus] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setStatus("pending");
    try {
      const response = await fetch("/api/v1/pilote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, role, consent: data.consent === "on" }),
      });
      setStatus(
        response.ok
          ? "ok"
          : response.status === 429
            ? "Trop de demandes. Réessayez dans une minute."
            : response.status === 422
              ? "Vérifiez les informations saisies."
              : "Service indisponible. Réessayez plus tard.",
      );
    } catch {
      setStatus("Vérifiez votre connexion et réessayez.");
    }
  }
  if (status === "ok")
    return (
      <div className="empty" role="status">
        <Check />
        <h3>Demande enregistrée</h3>
        <p>
          Merci pour votre intérêt ! Cette préinscription ne crée pas de compte{" "}
          {seller ? "vendeur" : ""}.
        </p>
      </div>
    );
  return (
    <form onSubmit={submit} className="register">
      <h3>
        {seller
          ? "Votre boutique sur SENSTYLE"
          : "Rejoignez la liste d’attente"}
      </h3>
      <p>
        {seller
          ? "Vous êtes créateur ou commerçant au Sénégal ? Proposez votre boutique pour le pilote à Dakar. Les candidatures seront examinées avant toute publication."
          : "Les comptes clients ouvriront avec le pilote. Inscrivez-vous pour recevoir un e-mail à l’ouverture dans votre région."}
      </p>
      {seller && (
        <label>
          Nom de la boutique
          <input name="shop" required minLength={2} maxLength={100} />
        </label>
      )}
      <label>
        Adresse e-mail
        <input
          name="email"
          required
          type="email"
          autoComplete="email"
          maxLength={254}
          placeholder="vous@exemple.sn"
        />
      </label>
      <label>
        Région
        <select name="region" defaultValue={region}>
          {regions.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <p>Préproduction : utilisez des données de test uniquement.</p>
      <label className="agree">
        <input type="checkbox" name="consent" required />
        J’accepte que SENSTYLE conserve mes informations et me contacte par
        e-mail uniquement au sujet du pilote.
      </label>
      <button className="primary" disabled={status === "pending"}>
        {status === "pending"
          ? "Envoi…"
          : seller
            ? "Envoyer ma candidature"
            : "Me préinscrire"}{" "}
        <ArrowRight />
      </button>
      {status && status !== "pending" && <p role="alert">{status}</p>}
    </form>
  );
}
function Registration({ role, region }: { role: "client" | "vendeur"; region: string }) {
  if (role === "vendeur") return <SellerAccount region={region} />;
  return <WaitlistRegistration role="client" region={region} />;
}

export default function Storefront() {
  const [slide, setSlide] = useState(0),
    [query, setQuery] = useState(""),
    [region, setRegion] = useState("Dakar");
  const [likes, setLikes] = useState<number[]>([]),
    [history, setHistory] = useState<Panel[]>([]),
    [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [cartLines, setCartLines] = useState<CartLine[]>([]);
  const drawer = useRef<HTMLDialogElement>(null);
  const panel = history.at(-1),
    current = slides[slide],
    results = search(query);
  useEffect(() => {
    try {
      const r = localStorage.getItem("sen-region");
      const saved = JSON.parse(localStorage.getItem("sen-fav") || "[]");
      const recent = normalizeSearchHistory(JSON.parse(localStorage.getItem("sen-search-history") || "[]"));
      queueMicrotask(() => {
        if (r && regions.includes(r)) setRegion(r);
        setRecentSearches(recent);
        if (Array.isArray(saved))
          setLikes(
            categories.flatMap((_, i) => (saved.includes(i) ? [i] : [])),
          );
      });
    } catch {}
  }, []);
  useEffect(() => {
    const loadCart = () => {
      try {
        const raw = localStorage.getItem("sen-cart");
        const parsed: unknown = raw ? JSON.parse(raw) : [];
        setCartLines(Array.isArray(parsed) ? parsed.filter((entry): entry is CartLine => validateCartLine(entry).length === 0) : []);
      } catch { setCartLines([]); }
    };
    loadCart();
    window.addEventListener("sen-cart-updated", loadCart);
    window.addEventListener("storage", loadCart);
    return () => { window.removeEventListener("sen-cart-updated", loadCart); window.removeEventListener("storage", loadCart); };
  }, []);
  function persistCart(next: CartLine[]) {
    setCartLines(next);
    try { localStorage.setItem("sen-cart", JSON.stringify(next)); } catch {}
  }
  const cartGroups = groupCartByStore(cartLines);
  const cartCount = cartLines.reduce((total, line) => total + line.quantity, 0);
  const cartTotal = getCartDisplayTotal(cartLines);
  useEffect(() => {
    const el = drawer.current;
    if (panel !== undefined) {
      if (!el?.open) el?.showModal();
      el?.scrollTo(0, 0);
    } else el?.close();
  }, [panel]);
  function open(p: Panel) {
    setHistory((old) => [...old, p]);
  }
  function close() {
    setHistory([]);
  }
  function save(i: number) {
    const next = likes.includes(i)
      ? likes.filter((n) => n !== i)
      : [...likes, i];
    setLikes(next);
    try {
      localStorage.setItem("sen-fav", JSON.stringify(next));
    } catch {}
  }
  function rows(ids: readonly number[]) {
    return (
      <div className="rows">
        {ids.map((i) => (
          <div className="row" key={i}>
            <button onClick={() => open(i)}>
              <Image src={image(i)} alt="" width={78} height={78} />
              <span>
                {categories[i].name}
                <small>{categories[i].tags.slice(0, 3).join(" · ")}</small>
              </span>
            </button>
            {fav(i)}
          </div>
        ))}
      </div>
    );
  }
  function fav(i: number) {
    return (
      <button
        aria-label={`Favori ${categories[i].name}`}
        aria-pressed={likes.includes(i)}
        onClick={() => save(i)}
      >
        <Heart fill={likes.includes(i) ? "currentColor" : "none"} />
      </button>
    );
  }
  function rememberSearch(value: string) {
    const next = normalizeSearchHistory([value, ...recentSearches]);
    setRecentSearches(next);
    try { localStorage.setItem("sen-search-history", JSON.stringify(next)); } catch {}
  }
  function find(e: FormEvent) {
    e.preventDefault();
    if (query.trim().length >= 2) rememberSearch(query.trim());
    open("search");
  }
  const searchBox = (inside = false) => (
    <form
      className="search"
      onSubmit={inside ? (e) => e.preventDefault() : find}
    >
      <button aria-label="Rechercher">
        <Search />
      </button>
      <input
        type="search"
        autoFocus={inside}
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        aria-label="Recherche dans les inspirations et catégories"
        placeholder="Rechercher un article, une catégorie..."
        list={inside ? "senstyle-search-options-panel" : "senstyle-search-options"}
      />
      <datalist id={inside ? "senstyle-search-options-panel" : "senstyle-search-options"}>
        {getSearchSuggestions(query).map((item) => (
          <option key={`${item.category}-${item.label}`} value={item.label} />
        ))}
      </datalist>
    </form>
  );
  const join = (
    <button className="primary" onClick={() => open("client")}>
      Être informé de l’ouverture <ArrowRight />
    </button>
  );
  const explore = (
    <button className="primary" onClick={() => open("menu")}>
      Explorer les catégories <ArrowRight />
    </button>
  );
  return (
    <>
      <a className="skipLink" href="#main-content">Aller au contenu principal</a>
      <header>
        <div className="bar">
          <div className="wrap">
            <button onClick={() => open("location")}>
              <MapPin />
              {region}, Sénégal <ChevronDown size={13} />
            </button>
            <span>
              <Truck /> Livraison organisée par chaque boutique
            </span>
            <div>
              <button onClick={() => open("vendeur")}>
                <Store />
                Créer un compte vendeur
              </button>
              <button onClick={() => open("help")}>
                <CircleHelp />
                Aide
              </button>
            </div>
          </div>
        </div>
        <div className="wrap mast">
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => open("menu")}
          >
            <Menu />
          </button>
          <Brand refreshOnClick />
          {searchBox()}
          <div className="actions">
            <button aria-label="Mon compte" onClick={() => open("client")}>
              <UserRound />
              <span>Mon compte</span>
            </button>
            <button aria-label="Favoris" onClick={() => open("favorites")}>
              <Heart />
              <span>Favoris</span>
              {!!likes.length && <b>{likes.length}</b>}
            </button>
            <button aria-label="Panier" onClick={() => open("bag")}>
              <ShoppingBag />
              <span>Panier</span>
              {!!cartCount && <b>{cartCount}</b>}
            </button>
          </div>
        </div>
        <nav>
          <div className="wrap">
            <button onClick={() => open("menu")}>
              <Menu size={19} />
              Toutes les catégories
            </button>
            {navigationCategoryIds.map((i) => (
              <button key={i} onClick={() => open(i)}>
                {categories[i].name}
              </button>
            ))}
            <button
              onClick={() => {
                setSlide(0);
                open("collection");
              }}
            >
              <Sparkles size={17} />
              Collection de saison
            </button>
          </div>
        </nav>
      </header>
      <main id="main-content">
        <section className="hero" aria-label="Campagnes">
          <Image
            key={slide}
            className="banner"
            src={`/${current.img}.jpg`}
            alt=""
            fill
            priority
            sizes="100vw"
          />
          <div className="wrap heroInner">
            <div className="copy" aria-live="polite" key={slide}>
              <div className="eyebrow">
                {current.label}
              </div>
              <h1>
                {current.title}
                <em>{current.accent}</em>
              </h1>
              <button className="primary" onClick={() => open("collection")}>
                {current.cta}
                <ArrowRight />
              </button>
            </div>
            <div className="dots">
              {slides.map((s, i) => (
                <button
                  key={s.img}
                  aria-label={s.label}
                  aria-current={slide === i}
                  onClick={() => setSlide(i)}
                />
              ))}
            </div>
            <div className="arrows">
              <button
                aria-label="Précédent"
                onClick={() => setSlide((slide + 2) % 3)}
              >
                <ChevronLeft />
              </button>
              <button
                aria-label="Suivant"
                onClick={() => setSlide((slide + 1) % 3)}
              >
                <ChevronRight />
              </button>
            </div>
          </div>
        </section>
        <section className="wrap browse">
          <div className="heading">
            <h2>Explorer par catégorie</h2>
            <button onClick={() => open("menu")}>
              Tout voir <ArrowRight size={18} />
            </button>
          </div>
          <div className="tiles">
            {categories.map((c, i) => (
              <button className="tile" key={c.name} onClick={() => open(i)}>
                <Image src={image(i)} alt="" fill sizes="(max-width: 720px) 44vw, (max-width: 900px) 29vw, 15vw" />
                <span>
                  {c.name}
                  <ArrowUpRight size={19} />
                </span>
              </button>
            ))}
          </div>
        </section>
        <LiveCatalogue />
        <section className="wrap promo">
          <div>
            <div className="eyebrow">Créateurs & boutiques du Sénégal</div>
            <h2>Les talents d’ici</h2>
            <p>Vous êtes boutique, styliste ou créateur ? Créez votre compte vendeur, vérifiez votre e-mail, puis déposez votre candidature pour le pilote à Dakar.</p>
          </div>
          <button className="primary" onClick={() => open("vendeur")}>
            Créer un compte vendeur <ArrowRight />
          </button>
        </section>
      </main>
      <footer className="wrap">
        <Brand />
        <button onClick={() => open("help")}>Centre d’aide</button>
        <button onClick={() => open("privacy")}>Confidentialité</button>
        <button onClick={() => open("client")}>Liste d’attente</button>
      </footer>
      <dialog
        ref={drawer}
        aria-label="SENSTYLE"
        onCancel={close}
        onClick={(e) => {
          if (e.target === drawer.current) close();
        }}
      >
        <div className="sheet">
          <div className="sheetHead">
            {history.length > 1 && (
              <button
                aria-label="Retour"
                onClick={() => setHistory(history.slice(0, -1))}
              >
                <ArrowLeft />
              </button>
            )}
            <h2>
              {typeof panel === "number"
                ? categories[panel].name
                : panel === "collection" && slide
                  ? current.label
                  : panel && titles[panel]}
            </h2>
            <button aria-label="Fermer" onClick={close}>
              <X />
            </button>
          </div>
          {panel === "menu" && rows(menuCategoryIds)}
          {panel === "collection" && (
            <>
              <p>
                Découvrez les inspirations de la saison et gardez vos univers
                préférés en favoris. Les ventes ne sont pas encore ouvertes.
              </p>
              {rows(current.ids)}
            </>
          )}
          {panel === "search" && (
            <>
              {searchBox(true)}
              <p>
                {results.length
                  ? "Univers à explorer · Avant-première"
                  : "Aucun univers trouvé. Essayez « robes » ou « baskets »."}
              </p>
              {results.length ? rows(results) : explore}
              {!query.trim() && recentSearches.length > 0 && (
                <section className="searchHistory" aria-label="Recherches récentes">
                  <div className="heading">
                    <h3>Recherches récentes</h3>
                    <button type="button" onClick={() => { setRecentSearches([]); try { localStorage.removeItem("sen-search-history"); } catch {} }}>Effacer</button>
                  </div>
                  {recentSearches.map((item) => (
                    <button className="historyItem" type="button" key={item} onClick={() => setQuery(item)}><Search size={16} />{item}</button>
                  ))}
                </section>
              )}
            </>
          )}
          {typeof panel === "number" && (
            <>
              <Image
                className="portrait"
                width={508}
                height={508}
                src={image(panel)}
                alt={`Inspiration ${categories[panel].name}`}
              />
              <div className="heading">
                <h3>Inspiration de saison</h3>
                {fav(panel)}
              </div>
              <p>{categories[panel].story}</p>
              <h4>Catégories prévues</h4>
              <div className="chips">
                {categories[panel].tags.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </div>
              <p>
                Visuel éditorial. Les articles des boutiques ne sont pas encore
                en vente.
              </p>
              {join}
            </>
          )}
          {panel === "favorites" &&
            (likes.length ? (
              <>
                <p>Vos univers enregistrés sur cet appareil.</p>
                {rows(likes)}
              </>
            ) : (
              <div className="empty">
                <Heart />
                <h3>Aucun favori pour le moment</h3>
                <p>Touchez le cœur d’un univers pour le retrouver ici.</p>
                {explore}
              </div>
            ))}
          {panel === "bag" && (
            cartGroups.length ? (
              <section className="cartPanel" aria-label="Contenu du panier">
                <p className="cartIntro">Votre sélection est enregistrée uniquement sur cet appareil. Les prix et stocks seront revérifiés avant toute commande.</p>
                <p className="cartDeliveryNotice">{MARKETPLACE_DELIVERY_NOTICE}</p>
                {cartGroups.map((group) => (
                  <section className="cartStoreGroup" key={group.storeId}>
                    <h3><Store size={17} aria-hidden="true" /> {group.storeName}</h3>
                    <p className="cartStoreDelivery">Livraison organisée par cette boutique : convenez avec le vendeur des modalités, frais éventuels et délais avant toute commande.</p>
                    {group.lines.map((line) => (
                      <article className="cartLine" key={line.productId + ":" + line.variantId}>
                        <div className="cartLineInfo"><strong>{line.productTitle}</strong><span>{line.variantLabel}</span><b>{formatXof(line.unitPriceXof)}</b></div>
                        <label className="cartQuantity">Quantité
                          <select value={line.quantity} aria-label={`Quantité de ${line.productTitle}`} onChange={(event) => persistCart(setCartLineQuantity(cartLines, line.productId, line.variantId, Number(event.target.value)))}>
                            {Array.from({ length: 10 }, (_, index) => index + 1).map((quantity) => <option key={quantity} value={quantity}>{quantity}</option>)}
                          </select>
                        </label>
                        <button className="cartRemove" type="button" onClick={() => persistCart(removeCartLine(cartLines, line.productId, line.variantId))}>Supprimer</button>
                        <span className="cartLineTotal">{formatXof(line.unitPriceXof * line.quantity)}</span>
                      </article>
                    ))}
                    <p className="cartSubtotal">Sous-total indicatif · {formatXof(group.subtotalXof)}</p>
                  </section>
                ))}
                <div className="cartGrandTotal"><span>Total indicatif</span><strong>{cartTotal === null ? "Total trop élevé pour être calculé" : formatXof(cartTotal)}</strong></div>
                <p className="cartDisclaimer">Aucune commande n’est créée et aucun paiement n’est possible pour le moment.</p>
                <button className="cartClear" type="button" onClick={() => persistCart([])}>Vider le panier</button>
              </section>
            ) : (
              <div className="empty"><ShoppingBag /><h3>Votre panier est vide</h3><p>Ajoutez une variante depuis une fiche produit. Votre sélection restera sur cet appareil.</p>{explore}</div>
            )
          )}
          {(panel === "client" || panel === "vendeur") && (
            <Registration key={panel} role={panel} region={region} />
          )}
          {panel === "location" && (
            <>
              <p>
                Le pilote est prévu à Dakar et dans sa banlieue. Votre choix est
                mémorisé sur cet appareil pour la préinscription.
              </p>
              {regions.map((r) => (
                <button
                  key={r}
                  className="option"
                  onClick={() => {
                    setRegion(r);
                    try {
                      localStorage.setItem("sen-region", r);
                    } catch {}
                    close();
                  }}
                >
                  {r}
                  {region === r ? <Check /> : <ChevronRight />}
                </button>
              ))}
            </>
          )}
          {panel === "help" && (
            <>
              {[
                [
                  "Comment acheter ?",
                  "SENSTYLE est en préouverture. La collection présente des inspirations, sans articles disponibles à la vente. Inscrivez-vous sur la liste d’attente pour suivre le lancement.",
                ],
                [
                  "Quelles zones seront desservies ?",
                  "Dakar et sa banlieue sont prévus pour le premier pilote. Les tarifs et délais seront communiqués avant l’ouverture.",
                ],
                [
                  "Comment proposer ma boutique ?",
                  "Créez d’abord un compte vendeur et vérifiez votre adresse e-mail. Une fois connecté, vous pourrez déposer votre candidature. Chaque boutique est examinée avant validation et publication.",
                ],
                [
                  "Comment retrouver mes favoris ?",
                  "Les univers marqués d’un cœur sont conservés uniquement dans ce navigateur. Cliquez à nouveau sur le cœur pour les retirer.",
                ],
                [
                  "Où sont conservées mes recherches ?",
                  "Les six dernières recherches sont conservées localement dans ce navigateur. Vous pouvez les effacer depuis le panneau Recherche ; elles ne sont pas envoyées au serveur.",
                ],
              ].map(([q, a]) => (
                <details key={q}>
                  <summary>
                    {q}
                    <Plus />
                  </summary>
                  <p>{a}</p>
                </details>
              ))}
              {join}
            </>
          )}
          {panel === "privacy" && (
            <>
              <h3>Avant-première SENSTYLE</h3>
              <p>
                La région, les favoris d’univers et l’historique de recherche restent dans ce navigateur. Vous pouvez effacer l’historique depuis le panneau Recherche ou supprimer les données du site.
              </p>
              <p>
                Si vous vous préinscrivez, votre e-mail, votre région, votre
                profil client ou vendeur et le nom éventuel de votre boutique
                sont enregistrés avec votre consentement pour organiser le
                pilote. Aucun paiement n’est collecté. N’envoyez pas de
                documents d’identité.
              </p>
              <p>
                Environnement de préproduction : utilisez uniquement des données
                de test.
              </p>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
