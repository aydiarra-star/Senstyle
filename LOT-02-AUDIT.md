# SENSTYLE — Lot 02 : audit technique et trajectoire marketplace

## 1. Périmètre audité

Audit réalisé sur le commit `6c8cf8750ab89db48c0ed322125343395b228218`, branche `arena/071e172c-senstyle`, qui contient les travaux de vitrine, les neuf visuels JPEG, la recherche lexicale et sa suite de tests. Ce lot est une photographie du code consulté ; il ne certifie pas les services externes ni la configuration de production.

## 2. Architecture existante

- **Application** : Next.js 16 App Router, React 19, TypeScript strict.
- **UI** : `src/app/storefront.tsx` concentre actuellement le header, le carrousel, les catégories, les panneaux/dialogues, les favoris locaux, la préinscription et le pied de page.
- **Styles** : `src/app/globals.css`, CSS global avec variables de marque, règles responsive et prise en compte de `prefers-reduced-motion`.
- **Données éditoriales** : `src/modules/collection.ts` contient six univers, trois slides et une recherche lexicale sur les catégories/tags. Ce n'est pas un moteur de recherche catalogue.
- **Préinscription** : `src/modules/pilot.ts`, route `POST /api/v1/pilote`, table Drizzle `pilot_registrations`.
- **Base** : PostgreSQL via `pg` et Drizzle ORM ; une seule table métier visible dans le schéma actuel.
- **Assets** : JPEG et SVG sous `public/`.
- **Qualité** : scripts lint, typecheck, build et tests de recherche. Le test d'intégration de préinscription dépend d'une base configurée ; le script `npm test` actuel ne l'exécute pas. Le test navigateur existant requiert Playwright/Chromium disponibles dans l'environnement.

## 3. Fonctionnalités réellement présentes

| Domaine | État vérifié dans le code |
|---|---|
| Vitrine / univers / campagnes | Présents, contenu éditorial statique |
| Recherche | Recherche locale dans six catégories et leurs tags |
| Favoris | Favoris d'univers conservés dans le navigateur |
| Région | Choix local mémorisé dans le navigateur |
| Préinscription client / vendeur | Formulaire et endpoint d'enregistrement, pas de compte créé |
| Catalogue marchand / prix / stock | Non présent |
| Fiche produit / variantes / avis | Non présent |
| Panier / checkout / commandes | Non présent ; le panneau panier explique la préouverture |
| Authentification / rôles / sessions | Non présent |
| Espace vendeur / administration | Non présent |
| Paiement / livraison / retours | Non intégré |
| Diaspora / multi-devise | Non intégré |

Les visuels de campagne sont des illustrations éditoriales et ne doivent pas être interprétés comme des offres ou des produits en stock. Aucun produit, vendeur, prix, avis, disponibilité ou indicateur commercial ne doit être inventé pour remplir les sections futures.

## 4. Points de vigilance techniques

1. `storefront.tsx` est un composant client volumineux ; le découpage doit se faire par composants cohérents sans modifier les interactions existantes.
2. Les données de catégories et de campagne sont statiques ; elles doivent rester séparées du futur catalogue transactionnel.
3. `search()` ne recherche que dans les six catégories et tags. Les filtres prix, taille, couleur, marque, boutique, localisation, stock et tri ne peuvent pas être fiables avant la création d'un catalogue réel.
4. Les favoris et la région sont stockés localement ; ils ne sont pas synchronisés avec un compte.
5. Le schéma DB visible ne contient que les préinscriptions. Ne pas bâtir un faux checkout sur cette table.
6. La limitation de débit de la route pilote est en mémoire et par processus ; elle ne constitue pas une protection distribuée.
7. Le layout définit `robots: noindex, nofollow`, cohérent avec une préouverture. Ne pas ouvrir l'indexation avant que les pages publiques aient un contenu réel et une validation de lancement.
8. Les images Next sont utilisées avec `unoptimized` dans la vitrine ; évaluer le pipeline d'images avant de retirer cette option, notamment pour les formats et l'hébergement Vercel.
9. Aucun prestataire de paiement, de livraison, d'e-mail transactionnel, de SMS ou de stockage objet n'est configuré dans le code audité.

## 5. Ordre de réalisation recommandé

### Lot 02A — Sécuriser et modulariser la vitrine
- Préserver les visuels, couleurs, typographies, textes et parcours existants.
- Extraire des composants de présentation (header, navigation, hero, catégories, panneaux, footer) sans changement fonctionnel.
- Ajouter des tests de composants/parcours et une vérification mobile/desktop reproductible.
- Améliorer accessibilité clavier, focus, libellés, reduced motion et chargement d'images.
- Garder le mode préouverture et les mentions honnêtes.

### Lot 02B — Modèle de catalogue réel
- Concevoir migrations additives : boutiques, profils publics de boutique, produits, médias, catégories, variantes, prix XOF, inventaire et états de publication.
- Définir les contraintes et index SQL, les règles de visibilité et les statuts de modération.
- Prévoir les migrations réversibles opérationnellement, les sauvegardes et une base de staging.
- Ne pas créer de données de démonstration dans les environnements de production.

### Lot 03 — Identité et contrôle d'accès
- Authentification, vérification d'adresse/numéro selon le fournisseur retenu, sessions sécurisées et révocables.
- Rôles client, vendeur, modérateur et administrateur attribués côté serveur.
- Isolation vendeur par propriétaire de ressource et tests négatifs inter-boutiques.
- Ne jamais déduire une permission du formulaire de préinscription.

### Lots 04–05 — Catalogue et découverte
- Pages catégorie, boutique et produit reliées aux données publiées.
- Recherche et filtres SQL réels, pagination, tri stable et états sans résultat.
- Favoris client persistants côté serveur après authentification, avec mode invité explicitement local si conservé.

### Lots 06–07 — Commandes et logistique
- Panier et réservation de stock atomique, commande parent et sous-commandes par vendeur.
- Calcul serveur des montants XOF et des frais de livraison depuis les zones réellement configurées.
- États de commande, annulation, retour, idempotence et journal d'événements.

### Lots 08–09 — Paiements et exploitation
- Sélection d'un prestataire compatible après vérification contractuelle et documentaire.
- Paiement vérifié côté serveur par webhook signé, rapprochement, idempotence et remboursements.
- Administration, statistiques calculées sur données réelles, audit, sauvegardes restaurables, observabilité et tests de charge.

## 6. Garde-fous de livraison

- Chaque lot est isolé dans une branche/PR dédiée, basée sur le dernier état validé.
- Ne pas fusionner une PR tant que CI, tests concernés et inspection visuelle mobile/desktop ne sont pas concluants.
- Toute dépendance nouvelle doit être justifiée.
- Aucune clé secrète dans le client, le dépôt ou les logs.
- Ne pas activer les paiements, commandes ou promesses de livraison avant les intégrations réelles et leurs tests.
- Préserver la branche et les changements de la PR #3 ; ce document est ajouté sur une branche distincte.


## 7. Fondations du catalogue — lot 02B (préparé, non activé)

Le schéma Drizzle et la migration additive `0001_marketplace_catalog` définissent désormais :
- `stores` : propriétaire lié à un sujet d'identité authentifié, slug, région et statut de validation ;
- `catalog_categories` : taxonomie éditoriale existante, initialisée avec les six univers déjà présents dans la vitrine ;
- `products` : rattachement boutique/catégorie, slug par boutique, description, statut et devise XOF ;
- `product_media` : médias ordonnés et texte alternatif ;
- `product_variants` : SKU, prix FCFA entier, prix comparatif, stock physique, stock réservé et activation.

Les contraintes SQL bloquent les prix non positifs ou hors plage entière sûre JavaScript, les réservations supérieures au stock, les prix comparatifs incohérents, les références invalides et les devises autres que XOF. Les règles de domaine vérifient également la propriété vendeur côté serveur et n'exposent publiquement que les produits publiés des boutiques actives.

**Important :** cette migration est versionnée mais n'a été exécutée sur aucune base. Aucune authentification, API catalogue, interface vendeur, stockage média ou publication de produit n'est activé par ce lot. Les catégories sont les six univers déjà affichés dans le code ; les autres univers demandés (tenues traditionnelles et beauté) seront ajoutés avec leur parcours UI et leur taxonomie dédiée.


## 8. Candidature vendeur — règles métier préparées (non activées)

Le module `src/modules/seller-onboarding.ts` formalise la validation d'une candidature (nom de boutique, personne de contact, e-mail, région autorisée et consentement) ainsi que les transitions permises : brouillon → soumise → en examen → demande d'informations / approuvée / rejetée. Une candidature approuvée ou rejetée est terminale dans ce workflow.

Ce module est volontairement pur et sans accès réseau ou base de données. Il ne crée ni compte, ni boutique, ni session et ne confère aucun rôle. L'autorisation des modérateurs, la persistance, la preuve de consentement et l'anti-abus devront être ajoutés côté serveur après sélection et configuration d'un fournisseur d'identité. Les tests couvrent les entrées invalides et les transitions interdites.


## 9. Première lecture publique du catalogue (API non transactionnelle)

La route `GET /api/v1/catalogue` expose uniquement les produits publiés appartenant à une boutique active, dans une catégorie active, et disposant d'au moins une variante active avec du stock disponible. Elle accepte une recherche textuelle, un slug de catégorie et une pagination bornée (24 éléments par défaut, 50 maximum). Les variantes exposent un indicateur de disponibilité plutôt que le stock exact ou le SKU interne. Les médias ne sont renvoyés que si leur URL est HTTPS et ne contient pas d'identifiants intégrés.

La route est une lecture publique uniquement : aucune création/modification, aucun panier, aucune commande, aucun paiement, aucune donnée de compte ou de contact vendeur. Les migrations catalogue doivent toujours être appliquées à la base de l'environnement avant de rendre cette route opérationnelle. En cas d'indisponibilité de base, elle répond 503 sans exposer de détails internes.


La fiche produit publique est disponible via `GET /api/v1/catalogue/{storeSlug}/{productSlug}`. Elle applique les mêmes contrôles de visibilité côté serveur, ne retourne que les variantes actives en stock et filtre les médias aux URL HTTPS sans identifiants. Les slugs sont validés avant toute requête. Cette route reste en lecture seule et dépend de la base configurée dans l'environnement.


---

## 10. Addendum — état du lot au 21 décembre 2026

Les éléments suivants ont été ajoutés après l'audit initial ; ils ne changent pas les limites d'exploitation listées plus haut.

### Fondations catalogue désormais présentes dans la branche
- Schéma Drizzle et migration additive pour boutiques, catégories, produits, médias et variantes.
- API publique en lecture seule : catégories actives, liste paginée et fiche produit publiée.
- Les API filtrent les boutiques actives et les produits publiés, exposent uniquement les variantes en stock et ne publient ni SKU ni stock exact.
- Les migrations sont exécutées dans les tests PostgreSQL PGlite. Elles ne sont pas encore exécutées sur une base de staging ou de production.

### Règles de candidature vendeur
- Validation des informations de candidature et machine d'état de modération testée.
- Ce module reste une règle métier pure : il ne crée ni compte, ni boutique, ni permission.
- L'endpoint pilote existant est une préinscription, pas une candidature vendeur persistée avec un workflow d'administration.

### Panier multi-vendeurs — domaine uniquement
- `src/modules/cart.ts` définit la validation des lignes, l'identité produit/variante, l'ajout et la suppression, la quantité bornée, le regroupement par boutique et les sous-totaux XOF d'affichage.
- Les tests couvrent les entrées invalides, les quantités, le regroupement multi-boutiques et les montants entiers.
- Les montants du navigateur sont des instantanés d'affichage uniquement. Tout futur checkout devra relire prix, disponibilité et stock depuis la base côté serveur ; ce module ne crée ni commande ni paiement.

### Prochaines dépendances bloquantes
1. Choisir et configurer le fournisseur d'authentification avant d'exposer une session ou une API vendeur.
2. Configurer une base de staging dédiée, effectuer sauvegarde et revue, puis appliquer les migrations explicitement.
3. Construire une API de candidature vendeur persistée et un parcours de modération avec autorisation côté serveur.
4. Construire les pages catalogue à partir de produits réels, puis un panier invité réellement relié à ces fiches.
5. Implémenter la revalidation serveur des prix et du stock avant toute commande ; ne pas activer le paiement avant sélection et intégration du prestataire.


## 11. Mise à jour — panier local et vérification du déploiement (21 décembre 2026)

Le parcours de panier de préparation a été relié à la fiche produit et au panneau panier de la vitrine.

- Depuis une fiche produit, une variante publiée et disponible peut être ajoutée au panier local ; les variantes sans stock ne sont pas ajoutables.
- Le stockage navigateur utilise la clé `sen-cart`. Les lignes sont revalidées à la lecture ; les données malformées sont ignorées.
- Les lignes identiques (produit + variante) sont regroupées ; les quantités peuvent être modifiées et les lignes supprimées.
- Le panneau présente les lignes groupées par boutique, les sous-totaux et un total indicatif en XOF.
- Les prix du navigateur sont des instantanés d'affichage. Aucun ordre, réservation de stock ou paiement n'est créé. Le futur checkout devra relire et revalider prix, statut de publication et stock depuis PostgreSQL.

### Validation CI du commit `60095c70fd15885dcd075765463bbeac5222ef85`

Exécution GitHub Actions #104 : succès complet.
- 51 tests passés, 0 échec, 0 test ignoré.
- ESLint : succès.
- TypeScript `tsc --noEmit` : succès.
- `drizzle-kit check` : succès.

Le déploiement Vercel Preview correspondant est `READY` et la page d'accueil répond HTTP 200 :
`https://senstyle-dh6wg1tgj-diarra6.vercel.app/`.

### Limites opérationnelles toujours ouvertes

- Les routes publiques `/api/v1/categories` et `/api/v1/catalogue` répondent actuellement HTTP 503 (`categories_unavailable` et `catalogue_unavailable`) sur cette Preview : aucune base de données de staging n'est connectée/opérationnelle pour ce catalogue.
- En conséquence, aucune fiche produit réelle ne peut être parcourue de bout en bout sur cette Preview ; le test HTTP de la page d'accueil ne vaut pas validation interactive du panier.
- Le test responsive visuel aux largeurs 1440, 1280, 768, 390 et 375 px et le parcours interactif réel restent à réaliser dans un navigateur graphique.
- La migration catalogue n'a pas été exécutée sur une base de staging ou de production. Aucune migration de production n'est autorisée par ce lot.
- La PR #4 reste non fusionnée jusqu'à la validation visuelle multi-résolution et à la validation d'une base de staging.


---

## 12. Rectification et état de validation — 25 décembre 2026

Cette section prévaut sur les descriptions plus anciennes de ce document lorsque celles-ci se contredisent.

### Règle de publication actuellement implémentée
- Tout produit créé par un vendeur démarre en `pending_review`, même si sa boutique est déjà active.
- Une publication exige une décision administrative distincte ; une boutique en attente ou suspendue ne rend aucun produit visible.
- Le test `src/modules/product-publication.test.mjs` vérifie les trois statuts de boutique, mais il teste le module métier seul : il ne simule pas encore l'API vendeur, la session Neon Auth, le stockage Blob et l'écriture PostgreSQL ensemble.

### Validation automatisée
- Commit contrôlé : `1fa5fea4130083a1647e0f501e5b69a6225c62c0`.
- Tests, ESLint, TypeScript, build Next.js et `drizzle-kit check` : succès dans l'exécution CI observée.
- Preview du projet Vercel principal `senstyle` : `READY` sur ce commit.
- La PR #4 reste ouverte en brouillon et non fusionnée.

### Contrôles encore nécessaires
- Parcours réel sur iPhone Safari : authentification vendeur, sélection photo, upload Blob, création du produit, puis vérification qu'il reste en attente.
- Vérifier le refus d'accès aux photos privées pour un compte non administrateur et l'isolation des boutiques entre deux vendeurs.
- Tester les décisions d'administration avec les permissions réelles, et vérifier les transitions en base.
- Construire un journal d'audit administratif durable ; il n'existe pas encore.
- Ne pas activer paiement, commande ou livraison : ces fonctions ne sont pas opérationnelles.

### Observation de schéma à traiter avant ouverture vendeur à plus grande échelle
L'index `stores_owner_subject_idx` n'est pas unique alors que le parcours de récupération de boutique recherche une boutique par `owner_subject` et peut en créer une si elle n'existe pas. L'audit de la Preview du 25 décembre ne trouve aucun propriétaire avec plusieurs boutiques, mais cela ne protège pas contre deux créations concurrentes. Ajouter une contrainte unique additive et traiter proprement le conflit de création avant d'élargir l'accès vendeur. Aucune migration de base n'a été appliquée pour cette observation.
