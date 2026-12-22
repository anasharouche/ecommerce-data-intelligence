# Phase 7.8 — Acceptation locale du candidat

**Décision F.R2 — PASS.** La Phase 7.8 est terminée localement. Ce résultat porte sur le candidat examiné et ne vaut ni publication GitHub de la Phase 7 ni autorisation de déploiement public.

## Table des matières

- [1. Candidat et recette réelle](#1-candidat-et-recette-réelle)
- [2. Configuration et sécurité](#2-configuration-et-sécurité)
- [3. Privilèges PostgreSQL et réserves](#3-privilèges-postgresql-et-réserves)
- [4. Limites de livraison](#4-limites-de-livraison)

## 1. Candidat et recette réelle

Le candidat 7.8.B a été reconstruit dans une copie isolée du frontend avec le fichier de verrouillage et 20 chemins de travail hors commit. Les contrôles de contrat, TypeScript, lint, formatage, les 193 tests Vitest dans 21 fichiers et la construction ont réussi. Les 30 tests Chromium de 7.7.E constituent une campagne antérieure distincte.

Chromium a ensuite chargé la construction de production face à FastAPI réel. Les quatre ressources ML ont été observées au chargement et à l’actualisation individuelle. Les essais ont couvert 360, 768, 1 024 et 1 440 px, thèmes clair et sombre, clavier, Axe, texte à 200 % et débordement horizontal. La latence a permis d’observer les chargements sans remplacer les réponses.

Lors de la reprise ciblée du scénario de coupure, la page déjà alimentée a conservé ses derniers résultats avec avertissement. Une page sans cache a affiché les erreurs initiales. Les quatre ressources dans chacun des deux états ont épuisé deux tentatives, soit 16 refus attendus. Après redémarrage, chaque nouvelle action a demandé uniquement la ressource concernée et effacé son erreur. Le bilan cumulé de 7.8.B compte 56 réponses ML HTTP 200 contrôlées, dont 12 pendant la reprise. Schémas Zod, origine CORS et identifiants de requête ont été vérifiés. Les décisions ML sont restées visibles.

## 2. Configuration et sécurité

L’audit de dépendances npm n’a signalé aucune vulnérabilité au moment du contrôle. L’audit de configuration a mis en évidence le risque d’exposition des valeurs d’entrée lors des erreurs de validation. La [correction D.R1](../src/api/core/config.py) reconstruit les diagnostics à partir de messages maîtrisés sans chaîner l’exception initiale. Les [tests de configuration](../tests/api/test_config.py) couvrent les représentations texte, structurées et journalisées ainsi que l’initialisation valide. La campagne ciblée D.R1 a validé 66 tests et un contrôle autonome de démarrage.

Les variables `VITE_` sont visibles du navigateur. Les informations de connexion restent côté serveur. Le [guide local](PHASE_7_8_GUIDE_EXPLOITATION_LOCALE.md) décrit les prérequis, les commandes et le nettoyage de session.

## 3. Privilèges PostgreSQL et réserves

L’observation hôte du 22 décembre 2026 a établi une écoute TCP 5432 limitée aux boucles locales IPv4 et IPv6. Les preuves SQL authentifiées ont été exécutées par le propriétaire sur `ecommerce_dw` avec `ecommerce_api_readonly` comme rôle de connexion et rôle effectif. Leur rapprochement hors ligne a clôturé la réserve ACL de 7.8.E en F.R2.

- Les modes transactionnels courant et par défaut sont en lecture seule. Les contrôles de privilèges sont indépendants de ces paramètres. Aucun rôle supplémentaire accessible par appartenance, héritage ou changement de rôle n’a été relevé.
- CONNECT sur la base et USAGE sur `analytics` sont directs sans délégation. Aucun CREATE applicatif ni accès à `dw` ou `staging` n’a été relevé.
- Les sept vues du schéma `analytics` disposent de SELECT direct et effectif sans option d’octroi. Le complément compte 19 colonnes et quatre contrôles par vue.
- Les contrôles consolidés n’ont relevé aucun SELECT applicatif inattendu, droit d’écriture métier, accès aux séquences, fonction applicative exécutable ou propriété locale ou partagée inattendue. TEMP provient de PUBLIC sans attribution directe ni délégation. Cette exception est admise pour le développement local.

| Vue approuvée | Grain |
| --- | --- |
| `vw_global_kpis` | Synthèse globale |
| `vw_monthly_sales` | Mois de vente |
| `vw_category_sales` | Catégorie |
| `vw_seller_performance` | Vendeur |
| `vw_delivery_performance` | Mois d’achat |
| `vw_customer_satisfaction` | Mois d’avis |
| `vw_delivery_satisfaction` | Groupe de livraison |

## 4. Limites de livraison

Les deux réserves de [7.5](PHASE_7_5_API_INTEGRATION.md) et la réserve ACL locale de 7.8.E sont closes. À la clôture de 7.8, la reproduction sur une extraction Git propre restait à vérifier. La mission 7.9.E a validé l’extraction du commit source `1a5e2e9` et la mission 7.9.F.R1 a levé la réserve de stabilité de Vitest après trois exécutions complètes réussies (193 tests dans 21 fichiers à chaque exécution). La reproductibilité antérieure de l’API 6.4 ne couvre pas l’ensemble de la Phase 7.

Le module graphique partagé mesuré lors de la recette représente 554,75 kB minifiés et 187,20 kB gzip. Son chargement différé limite les pages concernées. Le dépassement du seuil indicatif Vite de 500 kB reste documenté sans optimisation ni conclusion sur la latence utilisateur.

La qualification réseau externe, la politique CORS, la corrélation des erreurs 500, le démarrage partiel du pool, la restauration, les journaux et la supervision restent à examiner pour une cible future. La couverture hors Chromium et avec lecteur d’écran reste à définir. Déploiement public **NOT APPROVED**. Les [limites scientifiques](PHASE_7_7_ML_INSIGHTS.md) demeurent applicables indépendamment de l’acceptation du logiciel.
