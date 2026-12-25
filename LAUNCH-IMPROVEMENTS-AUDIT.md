# SENSTYLE — audit initial et améliorations lancement

Date : 25 décembre 2026  
Branche : `feature/senstyle-launch-improvements`  
HEAD contrôlé : `df93056deab39d24509d562dfbcc4d44a374d0e4`  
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
- GitHub Actions : exécution #304 (`51818372405`) sur le HEAD `df93056deab39d24509d562dfbcc4d44a374d0e4`, job `collection-search` terminé avec succès.
- Étapes CI réussies : installation, `npm test`, lint, TypeScript, build Next.js et `drizzle-kit check` avec PostgreSQL de test.
- Vercel Preview actuellement disponible : déploiement `dpl_GnzQ8REk7AyCQ4AJ13brn1DTwitL` en état `READY`, commit `4f68525665e7a4a7813c0e9ccaa26c048bd5c884`, URL `https://senstyle-knhv43t0w-diarra6.vercel.app`.
- Comparaison Git : le HEAD `df93056` est deux commits devant ce déploiement ; ces deux commits ne modifient que `LAUNCH-IMPROVEMENTS-AUDIT.md`. Les fichiers applicatifs sont identiques entre le déploiement et le HEAD contrôlé.
- Une nouvelle création de Preview pour le HEAD exact a été refusée par Vercel (quota quotidien `api-deployments-free-per-day`, HTTP 402). Aucun déploiement du HEAD exact n'a donc été créé. Le déploiement existant ne doit pas être présenté comme le build du HEAD.
- Neon Preview : sur le projet `weathered-art-93313305`, branche `br-autumn-shadow-bmm75mpt`, la table `public.store_delivery_profiles` existe ; l'entrée de migration 0006 est présente dans l'historique Drizzle ; 0 profil vendeur dans cette table au contrôle.
- Journaux d'exécution Vercel Preview : aucune erreur/fatal/warning retournée sur la fenêtre récente de 30 minutes contrôlée. Cela ne remplace pas un test fonctionnel authentifié.
- Tests unitaires : validation du profil vendeur, parsing du profil public, règles du panier et autres suites du dépôt exécutées par CI.
- Revue de code de la route vendeur : session Neon Auth vérifiée, email vérifié, boutique liée au sujet authentifié, refus des requêtes cross-site/origine invalide, JSON obligatoire, corps limité à 8 Ko, boutiques suspendues bloquées.
- Limite : aucune session vendeur réelle ni fiche produit publiée de test n'a été utilisée pour un test de bout en bout sur le Preview. Un appel non authentifié à `/api/v1/seller/delivery` a renvoyé `403 seller_application_required`, ce qui confirme un refus d'accès sans session admissible, mais ne valide pas le parcours authentifié.
- Configuration administration Preview : `SENSTYLE_ADMIN_EMAILS` a été créée et vérifiée pour la branche `feature/senstyle-launch-improvements`, en cible Preview et en mode secret. L'adresse administrateur a été fournie par le propriétaire du projet ; sa valeur n'est pas réexposée dans ce rapport. Le test fonctionnel authentifié du centre d'administration reste à effectuer.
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


## 8. Addendum de contrôle — 25 décembre 2026 (HEAD c9119f5)

Ce complément remplace toute interprétation antérieure de l'état du HEAD et des déploiements :

- HEAD contrôlé avant ce complément : `c9119f5b1052219e3f1ff6b82ae7fb52a843df78`.
- PR #5 : ouverte, en brouillon, non fusionnée ; branche de base `arena/lot-02-marketplace-foundations`. Aucun avis de revue ni fil de revue GitHub n'est enregistré au dernier contrôle.
- GitHub Actions, exécution #314 (`51830011439`), sur le HEAD exact `c9119f5` : succès. Le job `collection-search` a terminé avec succès les étapes installation, `npm test`, lint, TypeScript, build Next.js et `drizzle-kit check`.
- Les deux statuts Vercel attachés au HEAD sont en échec : la limite de déploiements quotidiens gratuits (`api-deployments-free-per-day`) a empêché la création des déploiements. Aucun déploiement Vercel n'est enregistré pour le SHA `c9119f5`.
- Le déploiement Preview READY contrôlé séparément est `dpl_E4sRzvtzxtAvPuNRTUWGVy2vPfB9`, URL `https://senstyle-git-feature-senstyle-launch-improvements-diarra6.vercel.app`, commit `3b288d46478bd622f9e6d9a0c991c58e0d58f379`. Il ne correspond PAS au HEAD actuel ; il ne valide donc pas les modifications ultérieures du logo/app icon et du clic de rechargement du logo d'accueil.
- La tentative de création d'un Preview exact pour `c9119f5` via l'intégration Vercel a également été refusée avec HTTP 403 (autorisation insuffisante). Aucune permission n'a été modifiée et aucun contournement de sécurité n'a été tenté.
- La revue de code ciblée des routes vendeur et fiche produit confirme les contrôles de session/email vérifié, validation stricte du profil, protection cross-site/origin, limite de corps JSON, filtrage de boutique suspendue, et publication des informations de livraison uniquement pour un profil explicitement public. Ces constats statiques ne remplacent pas un test de bout en bout authentifié.
- Tests authentifiés vendeur et administrateur Preview, tests manuels Safari iOS / Android Chrome / petit écran / réseau mobile : toujours non exécutés. Ils restent bloquants pour une validation complète de lancement.
- La PR reste en brouillon et non fusionnée. Aucun déploiement Production, aucune migration Production et aucune modification du logo d'en-tête n'ont été effectués.

**Décision :** CI code vert, mais validation de livraison incomplète. Ne pas fusionner tant qu'un Preview correspondant au HEAD n'est pas disponible et que les parcours authentifiés et tests mobiles requis n'ont pas été validés.

## Résultat CI confirmé — 25 décembre 2026

- Exécution GitHub Actions #315 (`51830982580`) sur le commit `913e9d1a1ee1677e43ee61c9c65cd217413caaf7` : terminée avec succès.
- Installation, `npm test`, lint, TypeScript, build Next.js et `drizzle-kit check` : toutes les étapes sont réussies.
- Les contrôles Vercel restent en échec à cause de la limite quotidienne du plan Hobby ; aucun déploiement Preview ne correspond à ce SHA. Les tests fonctionnels authentifiés et les essais manuels mobiles restent donc non validés.
