# SENSTYLE — audit initial et améliorations lancement

Date : 25 décembre 2026  
Branche : `feature/senstyle-launch-improvements`  
Dernier commit de la branche au début de cette mise à jour : `6a1b8da04f2643cf3cab159bee782787944796e4`  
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
| P0 parcours commande | panier, fiche produit, future API commande | Consentement explicite, récapitulatif vérifiable, aucune confirmation de paiement simulée |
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
- Ajout du profil de livraison vendeur : modes de remise, zones, politique de frais, délai indicatif, consignes et publication facultative.
- La fiche produit n'affiche les détails du profil que si le vendeur a explicitement choisi de les publier.
- Les informations publiques précisent que la livraison est organisée par le vendeur et que SENSTYLE n'assure pas le transport.

## 4. Tests et preuves vérifiés

- Inspection du dépôt, routes, composants, modules panier/recherche, configuration de build et workflow CI : effectuée.
- GitHub Actions : exécution `51811695927`, job `collection-search` terminé avec succès.
- Étapes CI réussies : installation, `npm test`, lint, TypeScript, build Next.js et `drizzle-kit check` avec PostgreSQL de test.
- Vercel Preview : déploiement `dpl_4zZct7CPTCV5pgqoX5rZ5CCB5WBv` en état `READY`, sur le commit `886ef148656ad80b398a919f96e49797e5ad64c6`. Ce déploiement précède les derniers commits visibles sur la branche et ne valide donc pas automatiquement le HEAD actuel.
- URL de ce Preview : `https://senstyle-ja93ypac5-diarra6.vercel.app`.
- Build Vercel : compilation Next.js réussie et TypeScript terminé avec succès pour le commit déployé ; le HEAD actuel doit être redéployé et revalidé avant toute validation finale.
- Neon Preview : sur le projet `weathered-art-93313305`, branche `br-autumn-shadow-bmm75mpt`, la table `public.store_delivery_profiles` existe ; l'entrée de migration 0006 est présente dans l'historique Drizzle ; 0 profil vendeur dans cette table au contrôle.
- Journaux d'exécution Vercel Preview : aucune erreur/fatal/warning retournée sur la fenêtre récente de 30 minutes contrôlée. Cela ne remplace pas un test fonctionnel authentifié.
- Tests unitaires : validation du profil vendeur, parsing du profil public, règles du panier et autres suites du dépôt exécutées par CI.
- Revue de code de la route vendeur : session Neon Auth vérifiée, email vérifié, boutique liée au sujet authentifié, refus des requêtes cross-site/origine invalide, JSON obligatoire, corps limité à 8 Ko, boutiques suspendues bloquées.
- Limite : aucune session vendeur réelle ni fiche produit publiée de test n'a été utilisée pour un test de bout en bout sur le Preview.
- Accès administration Preview incomplet : la route `getSenstyleAdmin()` exige `SENSTYLE_ADMIN_EMAILS`. La variable existe sur `arena/lot-02-marketplace-foundations`, mais elle est de type secret et sa valeur n'est pas récupérable ; elle est absente de `feature/senstyle-launch-improvements`. Ajouter explicitement l'adresse e-mail vérifiée du compte administrateur dans la variable Preview de la nouvelle branche avant de tester le centre de modération. Ne pas inventer ni exposer cette adresse.
- Limite : tests manuels sur Safari iOS, Android Chrome, petit écran et réseau mobile non exécutés ; ils nécessitent un appareil et une interaction réels.

## 5. Livraison en libre-service — règle métier et état actuel

- Le vendeur organise et exécute lui-même la livraison de ses ventes.
- Le client et le vendeur doivent convenir du mode de remise, des frais éventuels et du délai avant toute confirmation de commande.
- SENSTYLE ne doit pas se présenter comme transporteur, calculer un tarif non configuré ou garantir un délai non confirmé.
- Le profil vendeur permet de configurer : livraison par la boutique, retrait ou point de rendez-vous ; zones desservies ; frais à convenir, gratuits, fixes ou sur devis ; délai indicatif ; consignes ; publication facultative.
- Les profils privés ne sont pas exposés dans les fiches publiques.
- Aucun champ téléphone/WhatsApp public n'a été ajouté et aucune coordonnée personnelle n'est inventée ou exposée.
- La migration `0006_store_delivery_profiles.sql` est appliquée et vérifiée sur Neon Preview uniquement. Production n'a pas été modifiée.
- La table Preview est vide au contrôle : aucun profil vendeur n'a été créé à la place des vendeurs.
- La route publique conserve un affichage de fiche produit sans profil publié ; elle ne révèle que les conditions explicitement rendues publiques.
- Aucun checkout, paiement ou enregistrement de commande n'a été activé.

## 6. Étape métier suivante — commandes sans checkout prématuré

Après validation du profil de livraison et des parcours vendeurs, concevoir une demande de commande distincte du panier : vérification des stocks/prix côté serveur, récapitulatif par vendeur, acceptation explicite du client, acceptation ou refus par chaque vendeur, statut et historique. Ne pas appeler cela une commande confirmée avant acceptation du vendeur. Aucun paiement ne doit être simulé. Le canal de contact ne sera ajouté qu'après validation du contact public et consentement du vendeur.

## 7. Garde-fous

- Ne pas présenter de boutiques, produits, tarifs, délais, moyens de paiement ou commandes fictifs comme réels.
- Ne pas activer Wave, Orange Money, Free Money ou paiement à la livraison avant intégration et tests de bout en bout.
- Ne pas changer les clés localStorage, URL existantes ou données vendeur sans migration/compatibilité explicite.
- Toute migration distante nécessite une autorisation distincte ; Production reste hors périmètre.
- Ne pas fusionner la PR #5 et ne pas déployer en Production sans autorisation explicite.
