# Phase 7.5 — Intégration des API en lecture seule

Le client de la [Phase 7](PHASE_7_FRONTEND.md) partage un contrat de transport entre les pages tout en isolant les erreurs et les durées de vie de chaque ressource.

## Table des matières

- [1. Du contrat au navigateur](#1-du-contrat-au-navigateur)
- [2. Treize opérations GET](#2-treize-opérations-get)
- [3. Transport et cache](#3-transport-et-cache)
- [4. Diagnostic et preuves](#4-diagnostic-et-preuves)

## 1. Du contrat au navigateur

L’[export hors ligne](../frontend/scripts/export_openapi.py) utilise `app.openapi()` sans lancer le cycle de vie FastAPI. Le [JSON versionné](../frontend/contracts/openapi.json) alimente `npm run contracts:generate` via openapi-typescript. Depuis `frontend/`, `npm run contracts:check` vérifie la cohérence de la génération. Les [types TypeScript](../frontend/src/api/generated/openapi.ts) guident la compilation. À l’exécution, les [schémas Zod](../frontend/src/api/schemas) vérifient les réponses avant leur consommation.

Le client vérifie les paramètres, dont l’ordre chronologique, les formats ISO, les bornes de pagination et les champs de tri. Le filtre convertit les deux mois inclusifs en premiers jours `YYYY-MM-01`. Une borne absente reste omise. Le mois désigne une période civile et ne dépend pas du fuseau du navigateur.

## 2. Treize opérations GET

Le [catalogue détaillé](PHASE_7_8_ARCHITECTURE_API_GOUVERNANCE.md#contrats-et-ressources-http) précise les types, les paramètres et les statuts. Les routes suivantes indiquent les consommateurs actuels, intégrés progressivement après le socle.

| GET | Consommation et périmètre |
| --- | --- |
| `/api/v1/health/live` | System Status, processus FastAPI |
| `/api/v1/health/ready` | System Status, disponibilité PostgreSQL, état typé y compris en 503 |
| `/api/v1/analytics/overview` | Indicateurs globaux des pages de synthèse, ventes, livraison et avis |
| `/api/v1/analytics/sales/monthly` | Synthèse et ventes par mois d’achat |
| `/api/v1/analytics/categories` | Classements et détail des catégories |
| `/api/v1/analytics/sellers` | Classement et détail des vendeurs |
| `/api/v1/analytics/delivery/monthly` | Livraison par mois d’achat |
| `/api/v1/analytics/reviews/monthly` | Satisfaction par mois d’avis |
| `/api/v1/analytics/delivery-satisfaction` | Comparaison globale des groupes de livraison |
| `/api/v1/ml/metadata` | Candidat historique et protocole |
| `/api/v1/ml/evaluation/summary` | Évaluation agrégée et simulation rétrospective |
| `/api/v1/ml/evaluation/monthly` | Quatre évaluations mensuelles figées |
| `/api/v1/ml/limitations` | Limites scientifiques et avertissements |

## 3. Transport et cache

Le [client Fetch](../frontend/src/api/client/http.ts) omet les identifiants du navigateur, relie le signal d’annulation à un AbortController et borne chaque tentative. Il distingue annulation, expiration, réseau, statut HTTP, JSON illisible et réponse hors contrat. Pour diagnostiquer une erreur, rapprocher `X-Request-ID` et `error.request_id` lorsque disponibles. Une réponse 500 générique peut échapper à l’enveloppe normalisée.

Les [options TanStack Query](../frontend/src/api/query-options.ts) séparent les familles, ressources et paramètres normalisés. Deux consommateurs d’une clé identique partagent le cache. Un changement de tri ou de période crée une autre clé. L’annulation empêche une réponse dépassée de se substituer à la sélection courante.

| Famille | Délai | Fraîcheur / conservation inactive | Relance automatique après échec |
| --- | --- | --- | --- |
| Health | 5 s | 0 / 1 min | Aucune |
| Analytics | 15 s | 1 min / 15 min | Une au plus pour une erreur relançable, dont réseau, expiration ou HTTP 5xx |
| ML | 10 s | 24 h / 24 h | Une au plus pour réseau, expiration ou HTTP 503 |

Une annulation ou un échec de schéma ne déclenche pas de relance. La reprise de focus seule ne lance pas de requête. La reconnexion ou le remontage peut actualiser une entrée périmée. Les [formateurs](../frontend/src/lib/format.ts) utilisent Decimal.js pour distinguer montants décimaux, pourcentages Analytics déjà sur 100 et proportions ML à convertir une fois.

## 4. Diagnostic et preuves

Sur `/system-status`, les deux sondes sont indépendantes. La page visible les interroge toutes les 30 secondes. Une réponse positive de liveness et une readiness à 503 orientent le diagnostic vers la disponibilité de la base. Les agrégats historiques ML peuvent rester accessibles.

La mission C de 7.5 a validé 109 tests Vitest, 13 tests Chromium et 307 tests API hors ligne avec une omission PostgreSQL prévue. MSW couvre les réponses simulées. Les deux réserves de recette réelle ont été levées en 7.6.E1 par le relevé authentifié du rôle et le scénario corrigé de coupure puis reprise de FastAPI. Seuls les refus de connexion attendus ont été admis. Les dernières données valides restaient visibles avec avertissement avant récupération. La [recette 7.8](PHASE_7_8_LOCAL_ACCEPTANCE.md) précise la vérification ultérieure des droits.
