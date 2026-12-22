# Phase 7.8 — Architecture, contrats API et gouvernance ML

État du candidat local validé en mission 7.8.B. L’exploitation et la passation sont décrites dans le [guide local](PHASE_7_8_GUIDE_EXPLOITATION_LOCALE.md). Déploiement public **NOT APPROVED**.

- [Architecture et flux](#architecture-et-flux)
- [Contrats et ressources HTTP](#contrats-et-ressources-http)
- [Client, cache et erreurs](#client-cache-et-erreurs)
- [Gouvernance des résultats historiques](#gouvernance-des-résultats-historiques)

## Architecture et flux

```mermaid
flowchart LR
    O["Données source Olist"] --> ETL["ETL Python et Parquet"]
    ETL --> S["PostgreSQL staging"]
    S --> D["Entrepôt dw"]
    D --> V["Sept vues analytics"]
    V --> A["FastAPI Analytics"]
    V --> B["Modèle sémantique Power BI et rapports"]
    H["Instantané agrégé historique figé"] --> M["FastAPI Historical ML Insights"]
    A --> W["React et TypeScript"]
    M --> W
    P["FastAPI Health"] --> W
    D -. "readiness : disponibilité PostgreSQL" .- P
```

| Composant                       | Responsabilité et point d’entrée                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Données et entrepôt             | Le pipeline charge les données préparées dans `staging`. Les dimensions et faits résident dans `dw`. Les [vues Analytics](../sql/analytics) publient des agrégats réutilisés par FastAPI et Power BI. Les [rapports entrepôt](PHASE_3_DATA_WAREHOUSE.md) et [BI](PHASE_4_SQL_ANALYTICS_BI.md) détaillent les grains, définitions et contrôles.                                                                              |
| FastAPI                         | La [fabrique d’application](../src/api/main.py) monte les routeurs Health, Analytics et ML. SQLAlchemy et Psycopg exécutent les lectures Analytics sur les vues avec le rôle dédié. Le service ML lit l’instantané embarqué d’agrégats figés et fonctionne indépendamment de la disponibilité de PostgreSQL.                                                                                                                |
| Frontend React/TypeScript       | Le [routeur](../frontend/src/app/router.tsx) charge les pages à la demande. Cinq pages Analytics utilisent la même infrastructure HTTP. `/ml-insights` rend les résultats figés et leurs limites. `/system-status` affiche les deux sondes Health.                                                                                                                                                                          |
| Contrats et requêtes navigateur | Le [contrat OpenAPI versionné](../frontend/contracts/openapi.json) sert à générer les types TypeScript. Les [schémas Zod](../frontend/src/api/schemas) valident les réponses reçues. Le [client partagé](../frontend/src/api/client/http.ts) applique l’origine, le délai, l’annulation et le traitement des erreurs. [TanStack Query](../frontend/src/api/query-options.ts) gère les clés, le cache et les actualisations. |
| Tests                           | [Vitest et MSW](../frontend/src/test/server.ts) testent les réponses et erreurs simulées. Les [tests Playwright](../frontend/playwright.config.ts) couvrent les parcours avec leurs fixtures. Le contrôle 7.8.B de l’API réelle sur Chromium constitue une preuve distincte.                                                                                                                                                |
| Power BI                        | Le [projet PBIP](../powerbi/ecommerce_data_intelligence.pbip) utilise PostgreSQL à travers son modèle sémantique. Power BI et React sont deux consommateurs distincts. Les définitions et la validation Desktop restent dans le rapport BI.                                                                                                                                                                                 |

Le périmètre implémenté couvre l’exploitation locale des composants ci-dessus. L’orchestration, la supervision de production et un éventuel hébergement public relèvent d’autorisations distinctes. L’instantané ML est le résultat d’une publication expérimentale antérieure.

## Contrats et ressources HTTP

Le tableau résume les 13 opérations **GET** sous `/api/v1`. Le JSON OpenAPI fait autorité pour les types, paramètres, bornes et valeurs d’énumération. L’instance locale expose le contrat généré à `http://127.0.0.1:8000/openapi.json` et son interface à `http://127.0.0.1:8000/docs`.

| Route                                     | Paramètres                      | Réponse contractuelle                                                                                    |
| ----------------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `/api/v1/health/live`                     | Aucun                           | 200, `LivenessResponse`. Vérifie le processus API indépendamment de PostgreSQL.                          |
| `/api/v1/health/ready`                    | Aucun                           | 200 ou 503, `ReadinessResponse`. État de la connexion PostgreSQL.                                        |
| `/api/v1/analytics/overview`              | Aucun                           | 200, `GlobalKpis` avec `AnalyticsMeta`. Indicateurs globaux.                                             |
| `/api/v1/analytics/sales/monthly`         | Période                         | 200, liste `MonthlySales` avec `PeriodMeta`. Ventes par mois.                                            |
| `/api/v1/analytics/categories`            | Pagination et tri de catégories | 200, liste `CategorySales` avec `PaginationMeta`. Classement global.                                     |
| `/api/v1/analytics/sellers`               | Pagination et tri de vendeurs   | 200, liste `SellerPerformance` avec `PaginationMeta`. Classement global.                                 |
| `/api/v1/analytics/delivery/monthly`      | Période                         | 200, liste `DeliveryPerformance` avec `PeriodMeta`. Performance de livraison par mois.                   |
| `/api/v1/analytics/reviews/monthly`       | Période                         | 200, liste `CustomerSatisfaction` avec `PeriodMeta`. Avis et satisfaction par mois.                      |
| `/api/v1/analytics/delivery-satisfaction` | Aucun                           | 200, liste `DeliverySatisfaction` avec `AnalyticsMeta`. Comparaison descriptive par groupe de livraison. |
| `/api/v1/ml/metadata`                     | Aucun                           | 200, `MLMetadataResponse`. Identité du candidat, contrat des variables, populations et protocole.        |
| `/api/v1/ml/evaluation/summary`           | Aucun                           | 200, `MLEvaluationSummaryResponse`. Métriques globales figées et simulation Top 10 %.                    |
| `/api/v1/ml/evaluation/monthly`           | Aucun                           | 200, `MLMonthlyEvaluationResponse`. Quatre agrégats mensuels ordonnés dans le contrat.                   |
| `/api/v1/ml/limitations`                  | Aucun                           | 200, `MLLimitationsResponse`. Limites de la publication historique.                                      |

- **Période.** `start_date` et `end_date` sont facultatifs. Fournir les bornes mensuelles inclusives au format ISO `YYYY-MM-DD`, dans l’ordre chronologique si les deux sont présentes. Le frontend envoie les dates normalisées du mois choisi. Le périmètre est global en l’absence de bornes.
- **Pagination et tri.** `limit` de 1 à 100, 20 par défaut, `offset` positif ou nul, 0 par défaut. `sort_by=total_sales` et `sort_order=desc` par défaut. Le tri accepte `asc` ou `desc`. Les champs communs sont `total_sales`, `items_sold`, `total_orders` et `sales_rank`. Catégories ajoutent `avg_item_price` et `category_name`. Vendeurs ajoutent `avg_order_value`, `delay_rate` et `seller_id`.
- **Données.** Les réponses Analytics et ML utilisent `data` et `meta`. Les décimaux Analytics sont encodés sous forme de chaînes, avec les pourcentages sur l’échelle 0–100. Le ML utilise des nombres JSON et des ratios de proportion sur l’échelle 0–1. Un périmètre vide reste vide et une valeur nulle reste distincte de zéro. Les taux de livraison utilisent les commandes évaluées. La satisfaction rapporte les avis notés 4 ou 5 à l’ensemble des avis. Les taux agrégés s’appuient sur leurs numérateurs et dénominateurs.
- **Lecture seule.** Ni les pages ni ces opérations ne modifient les données. Les classement et pagination relèvent du serveur. La recherche vendeur et les exports CSV sur les deux pages concernées restent limités aux lignes chargées. Le contrat de pagination ne fournit pas de total.
- **Erreurs.** Le contrat expose `ErrorResponse` pour les 503 des sept Analytics et des quatre ML, ainsi que pour les 422 des trois courbes mensuelles et des classements catégories et vendeurs. Cette enveloppe contient `error.code`, `error.message` et `error.request_id`, avec détails éventuels. La readiness 503 conserve son schéma spécifique. Un 500 générique peut survenir et le client sait signaler un échec HTTP non normalisé.

Voir les rapports [Analytics](PHASE_6_3_API_VALIDATION.md) et [Historical ML Insights](PHASE_6_4_ML_INSIGHTS_API.md) pour les structures détaillées et les validations historiques.

## Client, cache et erreurs

FastAPI génère un `X-Request-ID` par réponse et expose cet en-tête aux origines autorisées. Pour le diagnostic, relever la route, le statut et l’identifiant. Le navigateur utilise par défaut une origine frontend `http://127.0.0.1:5173` ou `http://localhost:5173`, autorisées toutes deux par la configuration d’origine du backend. CORS dépend de la correspondance exacte du schéma, de l’hôte et du port. Le middleware autorise GET et OPTIONS et le client n’envoie pas d’identifiants navigateur.

| Famille       | Délai client par tentative | Fraîcheur et conservation en mémoire                  | Actualisation                                                                                                                 |
| ------------- | -------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Analytics     | 15 s                       | Frais 60 s, conservation 15 min après inactivité.     | Une relance automatique au plus pour une erreur marquée relançable, hors annulation.                                          |
| Historical ML | 10 s                       | Frais 24 h, conservation 24 h après inactivité.       | Une relance au plus pour réseau, délai ou HTTP 503. Les quatre ressources ont des clés et des rafraîchissements indépendants. |
| Health        | 5 s                        | Fraîcheur nulle, conservation 1 min après inactivité. | Aucun retry automatique. System Status sonde toutes les 30 s lorsqu’il est affiché et que le document est visible.            |

Le client distingue panne réseau, expiration du délai, annulation, échec HTTP, JSON illisible et violation de contrat. Les erreurs de validation du schéma ne sont pas relancées automatiquement. Une actualisation échouée peut laisser les derniers résultats en mémoire avec un avertissement. Un nouvel onglet ou un rechargement complet peut repartir sans données en cache.

## Gouvernance des résultats historiques

| Décision affichée                       | Champ et valeur canoniques        | Portée                                                              |
| --------------------------------------- | --------------------------------- | ------------------------------------------------------------------- |
| Historical experimental evaluation — GO | `experimental_evaluation = "GO"`  | Validité du protocole historique dans le périmètre documenté.       |
| Generalization — NO-GO                  | `generalization = "NO-GO"`        | Aucune validation de la généralisation ou des performances futures. |
| Production Readiness — NO-GO            | `production_readiness = "NO-GO"`  | Aucune autorisation de mise en production du candidat ML.           |
| Holdout — LOCKED                        | `holdout_locked = true`           | Le holdout final reste verrouillé.                                  |
| Inference — DISABLED                    | `inference_enabled = false`       | Aucune inférence ou prédiction individuelle.                        |
| Operational usage — PROHIBITED          | `operational_use_allowed = false` | Aucun scoring, alerte ou usage décisionnel opérationnel.            |

La consultation porte sur les agrégats figés, leurs métadonnées, leur provenance publiée, les limites et les avertissements. Les scores historiques non calibrés ne sont pas des probabilités fiables. Le Top 10 % simule une sélection rétrospective par lot mensuel. Il ne justifie aucune alerte ou intervention. La validité expérimentale ne démontre aucune performance future ni relation causale.

Le modèle, ses configurations historiques et l’instantané restent immuables. Aucun accès au holdout ni nouveau calcul, entraînement, ajustement de seuil ou recalibrage sur ce périmètre n’est permis. La page conserve les six décisions même en cas de panne de l’API. Les [décisions de la Phase 5](PHASE_5_MACHINE_LEARNING.md#22-décision-finale) et la [gouvernance de la publication](PHASE_6_4_ML_INSIGHTS_API.md#15-gouvernance) fournissent le cadre historique.
