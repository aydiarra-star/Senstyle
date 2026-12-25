"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Search, RefreshCw, Store, ArrowUpRight } from "lucide-react";
import {
  formatXof,
  getStartingPrice,
  parsePublicCataloguePage,
  type PublicCatalogueItem,
} from "@/modules/catalogue-view";

type Category = { id: string; name: string; slug: string };

export default function LiveCatalogue() {
  const [items, setItems] = useState<PublicCatalogueItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [category, setCategory] = useState("");
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [invalidResponse, setInvalidResponse] = useState(false);
  const [requestVersion, setRequestVersion] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/v1/categories", { signal: controller.signal })
      .then(async (response) => response.ok ? response.json() : null)
      .then((payload: unknown) => {
        if (!payload || typeof payload !== "object" || !("ok" in payload) ||
          payload.ok !== true || !("items" in payload) || !Array.isArray(payload.items)) return;
        const safe = payload.items.filter((item): item is Category =>
          !!item && typeof item === "object" &&
          "id" in item && typeof item.id === "string" &&
          "name" in item && typeof item.name === "string" &&
          "slug" in item && typeof item.slug === "string",
        );
        setCategories(safe);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: "8" });
    if (appliedQuery) params.set("q", appliedQuery);
    if (category) params.set("category", category);

    fetch(`/api/v1/catalogue?${params.toString()}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("catalogue_unavailable");
        return response.json();
      })
      .then((payload: unknown) => {
        const parsed = parsePublicCataloguePage(payload);
        if (!parsed) {
          setInvalidResponse(true);
          setItems([]);
          setHasMore(false);
          return;
        }
        setItems((current) => page === 1 ? parsed.items : [
          ...current,
          ...parsed.items.filter((item) => !current.some((existing) => existing.id === item.id)),
        ]);
        setHasMore(parsed.hasMore);
      })
      .catch((error: unknown) => {
        if (error instanceof Error && error.name === "AbortError") return;
        setUnavailable(true);
        setItems([]);
        setHasMore(false);
      })
      .finally(() => {
        if (controller.signal.aborted) return;
        setLoading(false);
        setLoadingMore(false);
      });

    return () => controller.abort();
  }, [page, appliedQuery, category, requestVersion]);

  function submitSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setItems([]);
    setLoading(true);
    setLoadingMore(false);
    setUnavailable(false);
    setInvalidResponse(false);
    setPage(1);
    setAppliedQuery(query.trim().slice(0, 80));
    setRequestVersion((version) => version + 1);
  }

  function chooseCategory(slug: string) {
    setItems([]);
    setLoading(true);
    setLoadingMore(false);
    setUnavailable(false);
    setInvalidResponse(false);
    setPage(1);
    setCategory(slug);
    setRequestVersion((version) => version + 1);
  }

  function retry() {
    setItems([]);
    setLoading(true);
    setLoadingMore(false);
    setUnavailable(false);
    setInvalidResponse(false);
    setPage(1);
    setRequestVersion((version) => version + 1);
  }

  return (
    <section className="liveCatalogue" aria-labelledby="live-catalogue-title">
      <div className="heading">
        <div>
          <div className="eyebrow">Sélection des boutiques</div>
          <h2 id="live-catalogue-title">Les articles disponibles</h2>
        </div>
      </div>
      <p className="catalogueIntro">
        Articles publiés par les boutiques validées, affichés depuis le catalogue SENSTYLE.
      </p>
      <form className="catalogueSearch" aria-label="Recherche dans les articles des boutiques" onSubmit={submitSearch}>
        <Search size={19} aria-hidden="true" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          maxLength={80}
          placeholder="Rechercher un article ou une création"
          aria-label="Rechercher dans les articles disponibles"
        />
        <button type="submit">Rechercher</button>
      </form>
      {categories.length > 0 && (
        <div className="catalogueFilters" aria-label="Filtrer par catégorie">
          <button type="button" aria-pressed={!category} onClick={() => chooseCategory("")}>Tout</button>
          {categories.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={category === item.slug}
              onClick={() => chooseCategory(item.slug)}
            >
              {item.name}
            </button>
          ))}
        </div>
      )}
      {loading && <p className="catalogueStatus" role="status">Chargement du catalogue…</p>}
      {!loading && unavailable && (
        <div className="catalogueNotice" role="status">
          <Store aria-hidden="true" />
          <h3>Catalogue momentanément indisponible</h3>
          <p>Les articles ne peuvent pas être chargés pour le moment. Réessayez un peu plus tard.</p>
          <button type="button" onClick={retry}><RefreshCw size={16} /> Réessayer</button>
        </div>
      )}
      {!loading && !unavailable && invalidResponse && (
        <p className="catalogueStatus" role="alert">La réponse du catalogue n’a pas pu être vérifiée. Aucun article n’est affiché.</p>
      )}
      {!loading && !unavailable && !invalidResponse && items.length === 0 && (
        <div className="catalogueNotice">
          <Store aria-hidden="true" />
          <h3>Les premières boutiques arrivent</h3>
          <p>Aucun article publié et disponible ne correspond à cette sélection pour le moment.</p>
        </div>
      )}
      {items.length > 0 && !unavailable && !invalidResponse && (
        <>
          <div className="catalogueGrid">
            {items.map((item) => {
              const price = getStartingPrice(item.variants);
              const cover = item.media[0];
              return (
                <article className="catalogueCard" key={item.id}>
                  <Link className="catalogueProductLink" href={`/catalogue/${encodeURIComponent(item.store.slug)}/${encodeURIComponent(item.slug)}`}>
                    <div className="catalogueImage">
                      {cover ? (
                        <Image
                          src={cover.url}
                          alt={cover.altText}
                          width={640}
                          height={760}
                          unoptimized
                          sizes="(max-width: 520px) 44vw, (max-width: 900px) 45vw, 22vw"
                        />
                      ) : (
                        <div className="catalogueImageFallback" aria-label="Visuel non fourni">
                          <Store aria-hidden="true" />
                        </div>
                      )}
                      <span className="catalogueImageAction" aria-hidden="true"><ArrowUpRight size={17} /></span>
                    </div>
                    <div className="catalogueCardBody">
                      <div className="catalogueCardMeta">{item.category.name}</div>
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                      <div className="catalogueStore"><Store size={15} aria-hidden="true" />{item.store.name}</div>
                      <strong>{price === null ? "Indisponible" : `À partir de ${formatXof(price)}`}</strong>
                      <span className="catalogueAvailability">
                        {price === null ? "Aucune variante disponible" : "Disponible en stock"}
                      </span>
                    </div>
                  </Link>
                </article>
              );
            })}
          </div>
          {hasMore && (
            <div className="catalogueMore">
              <button type="button" disabled={loadingMore} onClick={() => { setLoadingMore(true); setPage((current) => current + 1); }}>
                {loadingMore ? "Chargement…" : "Voir plus d’articles"}
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
