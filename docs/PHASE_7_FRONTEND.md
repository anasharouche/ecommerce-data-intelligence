# Phase 7 — Interface analytique React et TypeScript

**Acceptation locale acquise en 7.8.F.R2.** La Phase 7 est terminée. Les 15 commits ont été publiés sur GitHub le 22 décembre 2026 à 18 h 12 min 26 s UTC, jusqu’au commit `1a5e2e91bf225cf835a078ae2b8a7b2f596eb03b`. Déploiement public **NOT APPROVED**.

## Table des matières

- [1. Besoins et périmètre](#1-besoins-et-périmètre)
- [2. Architecture et dépendances](#2-architecture-et-dépendances)
- [3. Navigation et lecture](#3-navigation-et-lecture)
- [4. Validation et livraison](#4-validation-et-livraison)

## 1. Besoins et périmètre

L’interface permet de suivre les ventes, de comparer les vendeurs et de rapprocher livraison et satisfaction. L’utilisateur doit pouvoir identifier la population de chaque indicateur, lire les valeurs exactes et distinguer une absence de résultat d’une indisponibilité du service. Le volet scientifique présente les limites d’une expérience historique. Aucun parcours ne déclenche d’écriture métier, de prédiction ou de décision automatique.

Les jalons techniques traçables ici commencent en 7.4. Les pièces disponibles ne permettent pas d’attribuer une spécification ou un livrable distinct à chacune des étapes 7.1 à 7.3.

## 2. Architecture et dépendances

La [vue des flux](PHASE_7_8_ARCHITECTURE_API_GOUVERNANCE.md#architecture-et-flux) relie les fichiers Olist à l’entrepôt et aux sept vues PostgreSQL. FastAPI sert les agrégats Analytics en lecture seule. Power BI utilise ces vues séparément. Les résultats ML proviennent d’un instantané embarqué indépendant de la base. Les deux sondes Health permettent de localiser une panne.

| Emplacement | Responsabilité | Référence |
| --- | --- | --- |
| [frontend/src/app](../frontend/src/app) | React 19, TypeScript, navigation, thème et mise en page | [Socle 7.4](PHASE_7_4_FRONTEND_FOUNDATION.md) |
| [frontend/src/api](../frontend/src/api) | Fetch, validation Zod et cache TanStack Query | [Intégration 7.5](PHASE_7_5_API_INTEGRATION.md) |
| [frontend/src/components](../frontend/src/components) | Composants partagés, primitives Radix et graphiques Apache ECharts | [Analyses 7.6](PHASE_7_6_ANALYTICS_DASHBOARDS.md) |
| [frontend/src/features](../frontend/src/features) | Pages métier, santé et consultation expérimentale | [Résultats 7.7](PHASE_7_7_ML_INSIGHTS.md) |
| [frontend/src/lib](../frontend/src/lib) | Formatage Decimal.js, conversions graphiques et CSV | [Contrats et gouvernance](PHASE_7_8_ARCHITECTURE_API_GOUVERNANCE.md) |

Les versions directes sont déclarées dans [package.json](../frontend/package.json). Le [fichier de verrouillage](../frontend/package-lock.json) fixe la résolution pour npm. Vite assemble le client. Les données sensibles de connexion restent dans le processus serveur.

## 3. Navigation et lecture

Le [routeur](../frontend/src/app/router.tsx) redirige `/` vers `/overview` et charge chaque module à la demande.

| Route | Page | Question traitée |
| --- | --- | --- |
| `/overview` | Executive Overview | Quels indicateurs décrivent l’ensemble de l’activité ? |
| `/sales` | Sales & Products | Comment évoluent les ventes et quelles catégories dominent selon la mesure ? |
| `/sellers` | Seller Analytics | Qui arrive en tête du classement et que contient la page chargée ? |
| `/delivery` | Delivery Analytics | Quelle part des commandes évaluées est en retard ? |
| `/customers` | Customer Experience | Comment évoluent les avis et leur satisfaction ? |
| `/ml-insights` | Historical ML Insights | Que démontre l’évaluation expérimentale historique ? |
| `/system-status` | System Status | Le processus répond-il et la connexion à la base est-elle disponible ? |

## 4. Validation et livraison

Les tests Vitest avec MSW isolent les réponses HTTP. Playwright vérifie les parcours dans Chromium, dont le clavier, les thèmes, les petits écrans et les contrôles Axe. Les essais sur API réelle complètent ces simulations. Les alternatives textuelles et tabulaires permettent de consulter les chiffres sans dépendre du graphique. La couverture ne constitue pas une certification WCAG.

Suivre le [guide d’exploitation](PHASE_7_8_GUIDE_EXPLOITATION_LOCALE.md) pour préparer les services, limiter les origines autorisées et vérifier la construction. La [recette locale](PHASE_7_8_LOCAL_ACCEPTANCE.md) décrit la validation initiale du candidat et la vérification ultérieure de sa reproductibilité sur une archive Git propre. L’orchestration et la supervision de production restent hors périmètre.
