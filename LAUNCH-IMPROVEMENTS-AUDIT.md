# SENSTYLE — audit initial et améliorations lancement

Date : 25 décembre 2026  
Branche : `feature/senstyle-launch-improvements`  
Base : `arena/lot-02-marketplace-foundations` — commit `35679626d3f0c6030415ccfe5dc7ab3cb715dfaf`

## 1. Audit avant modification

### Stack et structure
- Next.js 16 / React 19 / TypeScript.
- PostgreSQL Neon, Drizzle ORM, Neon Auth.
- Vercel Blob pour les photos privées des vendeurs.
- Vitrine : `src/app/storefront.tsx`, catalogue public : `src/app/catalogue-preview.tsx`.
- Fiche produit : `src/app/catalogue/[storeSlug]/[productSlug]/product-detail.tsx`.
- Panier local : `src/modules/cart.ts`, persistance navigateur sous `sen-cart`.
- Authentification et candidature vendeur : `src/app/seller-account.tsx`, `src/app/seller-products.tsx`.
- Administration : `src/app/admin/*`, API modération sous `src/app/api/v1/admin/*`.

### Fonctionnalités existantes confirmées par inspection du code
- Recherche éditoriale/catégories dans la vitrine.
- Recherche distincte des produits réellement publiés dans le catalogue.
- Filtres de catégories et pagination du catalogue.
- Panier local multi-boutiques avec quantités et total indicatif.
- Fiche produit avec variantes et contrôle de disponibilité.
- Inscription/connexion vendeur, OTP et candidature à validation humaine.
- Dépôt de produits et images privées avec validation serveur.
- Publication séparée de la boutique et des produits, avec modération admin.

### Limites opérationnelles
- Le panier n'est pas une commande ; aucun checkout, paiement ou service de livraison n'est actif.
- SENSTYLE fonctionne en libre-service : chaque vendeur organise lui-même la livraison de ses commandes. SENSTYLE ne transporte pas les articles et ne fixe pas de frais ou délais génériques.
- Les frais/délais de livraison, retours/échanges et conditions commerciales doivent être configurés et confirmés avant affichage comme engagements.
- Le bouton flottant signalé n'a pas été identifié dans les fichiers de vitrine inspectés ; ne pas déplacer ou supprimer un élément sans preuve.
- Le libellé « Daim » n'a pas été retrouvé dans le dépôt inspecté.
- Les tests manuels Safari iOS, Android Chrome et réseau 4G n'ont pas été exécutés.

## 2. Plan additif

| Priorité | Fichiers probables | Critère d'acceptation |
|---|---|---|
| P0 UX mobile | `storefront.tsx`, `catalogue-preview.tsx`, `globals.css`, fiche produit | Aucun chevauchement connu, champs iOS sans zoom automatique, commandes tactiles >= 44 px |
| P0 achat/WhatsApp | panier, fiche produit, future API commande | Consentement explicite, récapitulatif vérifiable, aucune confirmation de paiement simulée |
| P0 informations commerciales | composants d'aide/fiche produit et configuration | Pas de tarif, délai ou politique inventé ; informations validées et accessibles |
| P1 vendeurs | `seller-account.tsx`, `seller-products.tsx`, dashboard admin | Candidature vérifiée, décision humaine, checklist et capacité pilote contrôlée |
| P1 performance/SEO/a11y | `layout.tsx`, composants image, `globals.css` | Métadonnées exactes, images optimisées, labels/focus/contraste testés |
| P1 analytique | nouveau module d'événements et endpoints | Mesure minimale, consentement et aucune donnée personnelle inutile |
| P2 préparation | modules dédiés | Internationalisation, avis et promotions non activés avant spécification |

## 3. Changements réalisés sur cette branche

- Retrait des libellés de campagne « 2027 » non justifiés par un calendrier de lancement confirmé ; remplacement par des libellés de saison.
- Libellé accessible de la recherche d'inspiration.
- Libellé accessible distinct pour la recherche du catalogue boutique.
- Cibles tactiles mobiles renforcées à 44 px sur les commandes concernées.
- Taille de saisie mobile portée à 16 px pour éviter le zoom automatique iOS.
- Grille catalogue existante conservée (4 colonnes desktop, 2 colonnes aux largeurs <= 900 px).

## 4. Tests et preuves

- Inspection du dépôt, routes, composants, modules panier/recherche, configuration de build et workflow CI : effectuée.
- CI sur le commit `5eeca2c` : workflow GitHub Actions #251 en cours au dernier contrôle (initialisation du conteneur PostgreSQL ; tests non encore exécutés).
- Contrôles Vercel du commit : échec signalé par Vercel avec `build-rate-limit` (limite de build du compte), distinct d'un échec de compilation applicative.
- Tests manuels 390 px, Safari iOS, Android Chrome, réseau 4G, navigation tactile : non exécutés.
- Aucun déploiement Preview/Production déclenché par cette branche.
- Aucune fusion effectuée.

## 5. Livraison en libre-service — règle métier intégrée

- Le vendeur organise et exécute lui-même la livraison de ses commandes.
- Le client et le vendeur doivent convenir du mode de remise, des frais éventuels et du délai avant toute confirmation de commande.
- SENSTYLE ne doit pas se présenter comme transporteur, calculer un tarif non configuré ou garantir un délai non confirmé.
- Les mentions de livraison ont été ajoutées à la vitrine, à la fiche produit, au panier par boutique et à l'espace vendeur.
- Un profil vendeur configurable a été préparé : modes de remise (livraison par la boutique, retrait, point de rendez-vous), zones desservies, politique de frais (à convenir, gratuit, fixe ou sur devis), délai indicatif, consignes et publication facultative.
- Les fiches produit publiques affichent uniquement les profils explicitement publiés par la boutique ; sans profil public, les conditions restent à convenir. Aucun contact personnel n'est ajouté.
- Aucun champ contact vendeur n'a été ajouté : le schéma inspecté ne contient pas de téléphone/WhatsApp public validé. Aucune coordonnée personnelle n'est exposée.
- Aucun checkout, paiement ou enregistrement de commande n'a été activé.
- Migration `0006_store_delivery_profiles.sql` créée et inscrite au journal Drizzle ; elle n'est pas appliquée à Neon Preview ni à Production. Le parcours vendeur de lecture/écriture nécessite cette migration pour être pleinement actif.
- La route publique conserve l'affichage du produit si la table de profil n'existe pas encore ; elle affiche alors le message générique de conditions à convenir.
- Tests unitaires ajoutés pour la validation du profil vendeur et du profil public. CI du nouveau commit à attendre.

## 7. Étape métier suivante — commandes sans checkout prématuré

Une fois le profil de livraison testé et la migration Preview approuvée, concevoir une demande de commande distincte du panier : vérification des stocks/prix côté serveur, récapitulatif par vendeur, acceptation explicite du client, confirmation vendeur, statut et historique. Ne pas appeler cela une commande confirmée avant acceptation du vendeur. Aucun paiement ne doit être simulé. Le canal de contact ne sera ajouté qu'après validation du contact public et consentement du vendeur.

## 5. Garde-fous

- Ne pas présenter de boutiques, produits, tarifs, délais, moyens de paiement ou commandes fictifs comme réels.
- Ne pas activer Wave, Orange Money, Free Money ou paiement à la livraison avant intégration et tests de bout en bout.
- Ne pas changer les clés localStorage, URL existantes ou données vendeur sans migration/compatibilité explicite.
- Toute migration distante nécessite une autorisation distincte ; Production reste hors périmètre.
