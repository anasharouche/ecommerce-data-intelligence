# Phase 6.1 — Audit technique et architecture du backend API

> **Périmètre : audit et conception uniquement.**
> Aucun backend FastAPI, endpoint, schéma PostgreSQL, artefact ML ou pipeline n'a été créé, modifié ou exécuté pendant cette phase.

## 1. Executive Summary

Le dépôt possède un socle suffisamment structuré pour commencer un backend analytique : un Data Warehouse PostgreSQL en constellation de faits, sept vues `analytics` validées par douze contrôles SQL, un modèle Power BI qui consomme exactement ces vues et des résultats ML historiques documentés. L'API peut donc réutiliser les contrats analytiques existants au lieu de reconstruire les KPI dans les routes HTTP.

La recommandation est une architecture FastAPI modulaire sous `src/api/`, avec des routers minces, des schémas Pydantic, des services responsables des règles de présentation, des repositories SQLAlchemy Core en lecture seule et une configuration centralisée. Pour le volume historique actuel et les requêtes analytiques bornées, un accès PostgreSQL **synchrone** via SQLAlchemy 2.x et Psycopg 3 est le choix initial le plus simple et le plus maintenable. FastAPI exécute les routes synchrones dans son pool de threads ; l'asynchrone ne sera reconsidéré que si des mesures de charge le justifient.

Le périmètre Analytics V1 doit couvrir les ressources directement soutenues par les vues existantes : overview, ventes mensuelles, catégories, vendeurs, livraison mensuelle, satisfaction mensuelle et satisfaction par statut de livraison. Les répartitions détaillées de statuts, paiements, clients géographiques et produits individuels nécessitent soit des requêtes directes explicitement approuvées sur `dw`, soit de nouvelles vues SQL validées ; elles ne doivent pas être inventées dans les routers.

L'API ML doit rester isolée de l'API Analytics. Sa première version doit publier uniquement des métadonnées, résultats figés et limitations issus des rapports Phase 5. Elle ne doit ni charger les fichiers `joblib`, ni scorer une commande, ni recalculer une métrique. Le candidat `strict_v1_logistic_top10_v1` reste expérimental, ses scores ne sont pas des probabilités fiables, sa généralisation est **NO-GO** et sa mise en production est **NO-GO**.

**Recommandation : GO WITH CONDITIONS.** Les conditions sont : approuver les contrats JSON, créer un compte PostgreSQL dédié en lecture seule, vérifier les objets sur une base non destructive, figer les dépendances API, valider les conventions monétaires et temporelles, et maintenir l'absence de scoring ML dans la première version.

### Légende de preuve

- **Constat vérifié dans le dépôt** : observé directement dans un fichier versionné ou dans l'état Git.
- **Constat documenté** : résultat historique repris d'un rapport validé, sans réexécution de PostgreSQL pendant cet audit.
- **Hypothèse à confirmer** : nécessite une décision humaine ou une vérification dans l'environnement cible.
- **Proposition architecturale** : recommandation pour les sous-phases 6.2 à 6.6, non implémentée ici.

## 2. État actuel du repository

### 2.1 État Git audité

**Constat vérifié dans le dépôt :**

- branche active : `main` ;
- dernier commit : `fc4ebdd feat(ml): complete experimental delivery delay modeling phase` ;
- seul changement local observé : `powerbi/ecommerce_data_intelligence.Report/definition/pages/pages.json` ;
- aucun fichier FastAPI n'existe actuellement ;
- le dossier `scripts/` est absent.

Le changement Power BI est indépendant de la Phase 6.1 et n'a pas été lu comme source à modifier, restauré ou indexé.

### 2.2 Organisation réutilisable

| Zone | Contenu actuel | Usage possible pour la Phase 6 |
|---|---|---|
| `src/etl/` | Extraction, transformation, chargement PostgreSQL | Référence de configuration ; aucun import depuis l'API |
| `src/ml/` | Contrats, datasets, entraînement et évaluation | Contrats documentaires seulement ; aucun couplage au runtime API V1 |
| `sql/staging/` | Dix tables de chargement | Hors périmètre de lecture de l'API |
| `sql/warehouse/` | Quatre dimensions, quatre faits et chargements | Source atomique pour extensions approuvées |
| `sql/analytics/` | Sept vues analytiques | Source prioritaire de l'API Analytics V1 |
| `sql/validation/` | Contrôles staging, warehouse et analytics | Référence des tests d'intégration |
| `powerbi/` | PBIP/PBIR/TMDL consommant les sept vues | Preuve de compatibilité des colonnes analytiques |
| `tests/` | Tests ETL et ML | Modèle d'organisation ; future zone `tests/api/` |
| `docs/` | Rapports Phases 1 à 5 | Sources autoritatives des règles et résultats historiques |

### 2.3 Dépendances actuelles

**Constat vérifié dans le dépôt :** [`requirements.txt`](../requirements.txt) contient déjà `psycopg[binary]==3.3.9` et `httpx==0.28.1`. Il ne déclare pas directement FastAPI, Pydantic, `pydantic-settings`, SQLAlchemy, Uvicorn ou pytest.

**Proposition architecturale :** ajouter et figer ces dépendances uniquement en Phase 6.2, après vérification de compatibilité avec Python 3.12 et les dépendances existantes. Une séparation runtime/développement pourra être décidée entre `requirements.txt`, un fichier de développement et, éventuellement, un futur `pyproject.toml` ; aucune migration de packaging n'est nécessaire pour démarrer.

## 3. Inventaire des composants réutilisables

### 3.1 Configuration PostgreSQL existante

[`src/etl/load.py`](../src/etl/load.py) et [`src/ml/dataset.py`](../src/ml/dataset.py) utilisent les variables `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER` et `DB_PASSWORD`. [`.env.example`](../.env.example) documente les mêmes clés sans secret.

**Décision :** conserver ces noms pour la compatibilité locale, mais encapsuler leur lecture dans une classe `Settings` Pydantic. L'API ne doit pas importer `get_connection()` depuis l'ETL : ce code ouvre une connexion destinée aux traitements batch et ne fournit ni pool, ni timeouts, ni compte en lecture seule.

### 3.2 Contrats analytiques existants

Les sept vues de [`sql/analytics/`](../sql/analytics/) forment déjà une couche de présentation. Le modèle TMDL les importe depuis `localhost:5432/ecommerce_dw` et ne crée pas de relations entre les vues agrégées, à l'exception des calendriers automatiques propres à chaque date. Les six mesures DAX confirment les règles de ratio de sommes dans [`_Measures.tmdl`](../powerbi/ecommerce_data_intelligence.SemanticModel/definition/tables/_Measures.tmdl).

### 3.3 Contrat ML strict

[`src/ml/contract.py`](../src/ml/contract.py) versionne `strict_v1.0.0` et neuf features : heure, jour de semaine, mois, trimestre et indicateur week-end d'achat ; État client ; latitude, longitude et disponibilité GPS client. Ce contrat reste une source documentaire. L'API V1 ne doit ni importer les modules d'entraînement, ni charger le pipeline candidat.

### 3.4 Éléments à ne pas réutiliser au runtime

- les fonctions ETL qui lisent ou écrivent des Parquet ;
- les scripts de chargement qui exigent des tables vides ;
- les modules d'entraînement, calibration, backtest ou holdout ;
- les fichiers locaux sous `models/`, ignorés par Git ;
- les fichiers Power BI comme couche d'accès aux données.

## 4. Audit du Data Warehouse

### 4.1 Niveau de preuve

| Niveau | Conclusion |
|---|---|
| Défini dans le code | Schémas, tables, colonnes, clés et vues décrits ci-dessous |
| Documenté comme validé | Volumes, douze contrôles analytics et KPI historiques des rapports Phases 3 et 4 |
| Vérifié dans PostgreSQL pendant cet audit | **Aucun** : aucune connexion PostgreSQL n'a été ouverte |

La présence d'un objet dans un script SQL ne prouve donc pas à elle seule son état actuel dans une instance PostgreSQL. Une vérification read-only sera un critère d'acceptation de la Phase 6.2.

### 4.2 Schémas et objets

[`sql/01_create_schemas.sql`](../sql/01_create_schemas.sql) définit `staging` et `dw`. [`01_create_global_kpis.sql`](../sql/analytics/01_create_global_kpis.sql) crée `analytics` si nécessaire ; les six scripts suivants y créent leurs vues.

| Schéma | Objets définis | Fonction |
|---|---:|---|
| `staging` | 10 tables | Chargement contrôlé des Parquet |
| `dw` | 4 dimensions, 4 faits | Constellation dimensionnelle atomique |
| `analytics` | 7 vues ordinaires | Agrégats BI et futurs contrats API |

**Constat vérifié dans le dépôt :** aucun `CREATE MATERIALIZED VIEW` ni `CREATE INDEX` explicite n'apparaît dans `sql/`. PostgreSQL crée néanmoins des index pour les clés primaires et contraintes uniques. Tout index supplémentaire doit être justifié par `EXPLAIN (ANALYZE, BUFFERS)` dans un environnement de test avant une modification SQL dédiée.

### 4.3 Tables de staging

Les définitions complètes sont dans [`01_create_staging_tables.sql`](../sql/staging/01_create_staging_tables.sql) et [`02_create_remaining_tables.sql`](../sql/staging/02_create_remaining_tables.sql).

| Table | Grain / clé | Données principales |
|---|---|---|
| `customers_clean` | `customer_id` | client, ZIP, ville, État, centroid GPS |
| `sellers_clean` | `seller_id` | vendeur, ZIP, ville, État, centroid GPS |
| `products_clean` | `product_id` | catégorie, dimensions, poids, qualité |
| `orders_clean` | `order_id` | statut et timestamps du cycle commande |
| `geolocation_zip` | préfixe ZIP | coordonnées agrégées et qualité |
| `order_items_clean` | (`order_id`, `order_item_id`) | produit, vendeur, prix, fret, total article |
| `order_payments_clean` | (`order_id`, `payment_sequential`) | moyen, échéances, montant |
| `order_payments_aggregated` | `order_id` | synthèse paiements par commande |
| `order_reviews_clean` | (`review_id`, `order_id`) | note, dates, texte et qualité |
| `order_reviews_aggregated` | `order_id` | synthèse avis par commande |

L'API ne doit pas interroger `staging` : cette couche est un tampon d'ingestion, pas un contrat de lecture.

### 4.4 Dimensions

Les dimensions sont définies dans [`01_create_dimensions.sql`](../sql/warehouse/01_create_dimensions.sql).

| Dimension | Grain | Clés | Colonnes utiles à l'API |
|---|---|---|---|
| `dw.dim_customer` | un `customer_id` source | `customer_key` PK, `customer_id` unique | `customer_unique_id`, ville, État, ZIP, latitude/longitude, qualité GPS |
| `dw.dim_product` | un produit | `product_key` PK, `product_id` unique | catégories PT/EN, dimensions, poids, flags qualité |
| `dw.dim_seller` | un vendeur | `seller_key` PK, `seller_id` unique | ville, État, ZIP, latitude/longitude, qualité GPS |
| `dw.dim_date` | un jour | `date_key` PK, `full_date` unique | année, trimestre, mois, jour, week-end |

Les coordonnées clients et vendeurs sont des centroïdes de préfixe ZIP, pas des adresses précises. Toute ressource géographique devra le signaler.

### 4.5 Tables de faits

Les faits et leurs références sont définis dans [`04_create_facts.sql`](../sql/warehouse/04_create_facts.sql).

| Fait | Grain | Clé métier unique | Dates | Mesures / statuts |
|---|---|---|---|---|
| `dw.fact_orders` | une commande | `order_id` | achat, approbation, transporteur, livraison, estimation | `order_status`, durée, retard, comptes et montants agrégés |
| `dw.fact_order_items` | un article de commande | (`order_id`, `order_item_id`) | limite d'expédition | prix, fret, total article, produit, vendeur |
| `dw.fact_payments` | une transaction de paiement | (`order_id`, `payment_sequential`) | — | type, échéances, montant, flags qualité |
| `dw.fact_reviews` | un avis lié à une commande | (`review_id`, `order_id`) | création, réponse | note, délai de réponse, flags texte/qualité |

Relations principales :

- `dim_customer` 1—N `fact_orders` ;
- `fact_orders` 1—N articles, paiements et avis ;
- `dim_product` et `dim_seller` 1—N `fact_order_items` ;
- `dim_date` référence plusieurs rôles de date.

Une jointure simultanée articles × paiements × avis au niveau commande peut multiplier les lignes. [`05_load_fact_orders.sql`](../sql/warehouse/05_load_fact_orders.sql) évite ce problème en agrégeant les articles et paiements séparément avant la jointure.

### 4.6 Vues analytiques

| Vue | Grain | Colonnes majeures | Source |
|---|---|---|---|
| `analytics.vw_global_kpis` | une ligne globale | commandes, ventes, paiements, livraison, avis | [`01_create_global_kpis.sql`](../sql/analytics/01_create_global_kpis.sql) |
| `analytics.vw_monthly_sales` | un mois d'achat | commandes, ventes, AOV, croissance | [`02_create_monthly_sales.sql`](../sql/analytics/02_create_monthly_sales.sql) |
| `analytics.vw_category_sales` | une catégorie | articles, commandes, ventes, part, rang | [`03_create_category_sales.sql`](../sql/analytics/03_create_category_sales.sql) |
| `analytics.vw_seller_performance` | un vendeur | commandes vendeur, articles, ventes, retard | [`04_create_seller_performance.sql`](../sql/analytics/04_create_seller_performance.sql) |
| `analytics.vw_delivery_performance` | un mois d'achat | évaluées, retard, à temps, durées | [`05_create_delivery_performance.sql`](../sql/analytics/05_create_delivery_performance.sql) |
| `analytics.vw_customer_satisfaction` | un mois de création d'avis | avis, notes, satisfaction, messages | [`06_create_customer_satisfaction.sql`](../sql/analytics/06_create_customer_satisfaction.sql) |
| `analytics.vw_delivery_satisfaction` | un statut de livraison | avis et satisfaction par statut | [`07_create_delivery_satisfaction.sql`](../sql/analytics/07_create_delivery_satisfaction.sql) |

Le script [`03_validate_analytics.sql`](../sql/validation/03_validate_analytics.sql) définit douze réconciliations avec les faits. Le rapport [`PHASE_4_SQL_ANALYTICS_BI.md`](PHASE_4_SQL_ANALYTICS_BI.md) consigne douze contrôles passants, sans export d'exécution horodaté versionné.

## 5. Matrice de traçabilité SQL → KPI → endpoint

| Domaine | KPI / ressource | Source SQL réelle | Grain | Filtres fiables | Risques / statut |
|---|---|---|---|---|---|
| Overview | commandes, ventes, AOV, paiements, retard, avis | `analytics.vw_global_kpis` | global | aucun | **Confirmée** ; snapshot non filtrable |
| Ventes | séries commandes et ventes | `analytics.vw_monthly_sales` | mois d'achat | `start_month`, `end_month` | **Confirmée** ; croissance du premier mois `NULL` |
| Catégories | ventes, articles, part, rang | `analytics.vw_category_sales` | catégorie | catégorie, limite, tri | **Confirmée** ; aucune dimension temps |
| Vendeurs | ventes, commandes, retards | `analytics.vw_seller_performance` | vendeur | État, ville, minimum évalué, limite, tri | **Confirmée** ; commandes multivendeurs non additives globalement |
| Livraison | volumes et taux | `analytics.vw_delivery_performance` | mois d'achat | période d'achat | **Confirmée** ; taux à recomposer par sommes |
| Avis | satisfaction et messages | `analytics.vw_customer_satisfaction` | mois de création d'avis | période d'avis | **Confirmée** ; mois différent du mois d'achat |
| Livraison × avis | satisfaction par statut | `analytics.vw_delivery_satisfaction` | statut | statut | **Confirmée** ; aucune dimension temps |
| Statuts commande | distribution détaillée | `dw.fact_orders.order_status` | statut | période d'achat, statut | **Probable à vérifier** ; nouvelle vue recommandée avant exposition |
| Paiements | répartition par moyen | `dw.fact_payments` | moyen de paiement | type | **Probable à vérifier** ; montants distincts des ventes |
| Clients | couverture géographique | `dw.dim_customer` | client source | État, ville | **Probable à vérifier** ; choisir `customer_id` ou `customer_unique_id` |
| Produits | produits individuels les plus vendus | `dw.fact_order_items` + `dw.dim_product` | produit | catégorie, limite | **Probable à vérifier** ; aucune vue produit actuelle |

Les quatre dernières ressources ne font pas partie du MVP tant que leur requête, grain, politique de filtre et validation ne sont pas approuvés. Une nouvelle vue SQL est préférable lorsqu'un contrat doit être partagé entre API, BI et contrôles.

## 6. Règles métier et risques de granularité

### 6.1 Ventes et commandes

- `Total Sales` est `SUM(fact_order_items.item_total_value)`, soit prix + fret ([`01_create_global_kpis.sql`](../sql/analytics/01_create_global_kpis.sql)).
- Les vues de ventes ne filtrent pas `order_status`. Elles représentent la valeur des lignes d'articles présentes, pas un chiffre d'affaires comptable reconnu.
- `Total Orders` compte toutes les lignes de `fact_orders`, tous statuts confondus.
- `Average Order Value` divise les ventes par les commandes contenant des articles.
- Les paiements sont une mesure séparée ; aucun rapprochement forcé avec les ventes n'est autorisé.
- Aucun modèle de remboursement n'est défini dans les fichiers SQL inspectés. L'API ne doit pas inventer de KPI net ou remboursé.

### 6.2 Livraison

- `is_delayed = TRUE` seulement si la date réelle de livraison est strictement postérieure à la date estimée ([`05_load_fact_orders.sql`](../sql/warehouse/05_load_fact_orders.sql)).
- Les taux utilisent les commandes évaluées, c'est-à-dire `is_delayed IS NOT NULL`.
- Les commandes sans statut de livraison évaluable ne sont ni retardées ni à temps.
- Un taux global filtré doit être `SUM(delayed_orders) / SUM(evaluated_orders)`, jamais la moyenne des taux mensuels.

### 6.3 Avis

- Le grain est l'avis, identifié par (`review_id`, `order_id`), pas seulement la commande.
- Une note 4 ou 5 est positive ; 1 ou 2 est négative ; 3 est neutre.
- Le taux de satisfaction global est le nombre d'avis positifs divisé par tous les avis.
- Un même ordre peut avoir plusieurs avis : les comptes d'avis et de commandes revues ne sont pas interchangeables.

### 6.4 Catégories et vendeurs

- Une commande peut contribuer à plusieurs catégories et plusieurs vendeurs.
- La somme des `total_orders` par catégorie ou vendeur ne doit pas être comparée au total global distinct.
- Les montants et articles restent additifs, car chaque ligne d'article appartient à une seule catégorie et à un seul vendeur.
- Les parts de ventes de catégorie et vendeur sont globales et ne sont pas filtrables par période dans les vues actuelles.

### 6.5 Dates et valeurs nulles

- Ventes, livraison et vendeurs utilisent le mois d'achat ; satisfaction utilise le mois de création de l'avis.
- Les timestamps PostgreSQL sont sans fuseau dans le schéma actuel. Leur interprétation métier locale doit être confirmée avant d'exposer des instants.
- Les endpoints V1 doivent privilégier les dates mensuelles `DATE`, sérialisées `YYYY-MM-DD`, sans conversion de fuseau.
- `NULL` représente une valeur inconnue ou un dénominateur absent ; il ne doit pas être converti arbitrairement en zéro.

## 7. Architecture FastAPI proposée

### 7.1 Arborescence cible

```text
src/
  api/
    __init__.py
    main.py
    core/
      config.py
      database.py
      errors.py
      logging.py
    dependencies/
      database.py
    routers/
      health.py
      analytics/
        overview.py
        sales.py
        categories.py
        sellers.py
        delivery.py
        reviews.py
      ml/
        metadata.py
        evaluation.py
        limitations.py
    schemas/
      common.py
      analytics.py
      ml.py
    repositories/
      analytics.py
    services/
      analytics.py
      ml_history.py
    resources/
      ml/
        phase_5_publication_v1.json
tests/
  api/
    unit/
    contract/
    integration/
```

Cette structure complète l'organisation `src/` existante sans déplacer l'ETL ou le ML. Le fichier JSON ML est une **proposition future** : il devra contenir uniquement un snapshot public approuvé, jamais un modèle ou des données du holdout ligne par ligne.

### 7.2 Responsabilités

| Couche | Responsabilité | Interdit |
|---|---|---|
| Routers | HTTP, dépendances, statut, sérialisation | SQL ou règles métier complexes |
| Schemas | Types Pydantic, contraintes, OpenAPI | Accès DB ou calcul métier |
| Services | Composition, ratios, conventions, orchestration | Création directe de connexions |
| Repositories | Requêtes paramétrées et mapping de lignes | Décisions HTTP ou présentation |
| Core | settings, engine/pool, logs, erreurs | Import des pipelines ETL/ML |
| Dependencies | cycle de session/connexion et injection | État global mutable |

### 7.3 Diagramme

```mermaid
flowchart LR
    R["React futur"] -->|HTTPS JSON| F["FastAPI /api/v1"]
    F --> AR["Routers Analytics"]
    F --> MR["Routers ML historique"]
    F --> H["Health"]
    AR --> AS["Services Analytics"]
    AS --> REP["Repositories SQLAlchemy Core"]
    REP --> POOL["Pool Psycopg 3"]
    POOL --> AV["analytics · vues validées"]
    AV --> DW["dw · faits et dimensions"]
    MR --> MS["Service ML historique"]
    MS --> SNAP["Snapshot public versionné"]
    DOC["Rapports Phase 5 figés"] -. source approuvée .-> SNAP
    CFG["Settings + secrets environnement"] --> F
    OBS["Logs structurés + request_id"] <-->|événements| F
```

## 8. Choix techniques justifiés

| Technologie | Décision | Justification |
|---|---|---|
| FastAPI | adopter | OpenAPI natif, validation, injection, tests HTTP simples |
| Pydantic v2 | adopter | contrats explicites, validateurs et sérialisation documentée |
| `pydantic-settings` | adopter | variables d'environnement typées et validation au démarrage |
| SQLAlchemy 2.x Core | adopter | pool, transactions read-only, requêtes composables ; ORM inutile pour des vues |
| Psycopg 3 | conserver | déjà utilisé et versionné ; driver PostgreSQL moderne |
| Accès synchrone | choix initial | requêtes courtes, maintenance plus simple, cohérence avec l'existant |
| pytest | adopter pour l'API | fixtures, monkeypatch, tests unitaires et intégration |
| httpx | conserver | client ASGI pour tests et futur client HTTP |
| Uvicorn | adopter | serveur ASGI de développement et runtime simple |

**Hypothèse à confirmer :** le déploiement cible et la concurrence attendue. Si les mesures montrent une saturation du pool de threads ou de longues attentes I/O, une migration ciblée vers `AsyncEngine` + `psycopg.AsyncConnection` pourra être étudiée. L'asynchrone ne doit pas être choisi par défaut sans bénéfice mesuré.

## 9. Catalogue des endpoints Analytics

### 9.1 Health

| Méthode et route | Objectif | Source | Réponse | Erreurs | Priorité |
|---|---|---|---|---|---|
| `GET /api/v1/health/live` | processus vivant | aucune | statut, version, timestamp UTC | 500 si bootstrap incomplet | P0 |
| `GET /api/v1/health/ready` | API prête et DB joignable | `SELECT 1` paramétré avec timeout | statut DB sans détail sensible | 503 si DB indisponible | P0 |

Le health check ne doit pas exécuter les vues analytiques ni exposer l'hôte, l'utilisateur ou la chaîne de connexion.

### 9.2 Overview

**`GET /api/v1/analytics/overview` — P0**

- Objectif : snapshot global des KPI validés.
- Source : `analytics.vw_global_kpis`.
- Paramètres : aucun ; la vue n'est pas temporellement filtrable.
- Réponse : objet KPI avec comptes, montants BRL, taux et date de génération API.
- Règles : ventes = articles + fret ; AOV sur commandes avec articles ; taux sur dénominateurs valides.
- Nulls : taux ou moyenne `null` si dénominateur nul.
- Pagination / tri : non applicables.
- Erreurs : 503 DB, 500 si la vue ne retourne pas exactement une ligne.
- Performance : lecture d'une vue globale recalculée ; mesurer avant cache.

### 9.3 Ventes mensuelles

**`GET /api/v1/analytics/sales/monthly` — P0**

- Source : `analytics.vw_monthly_sales`.
- Paramètres : `start_month`, `end_month` inclusifs au format `YYYY-MM-01`.
- Réponse : liste chronologique `{month, total_orders, delivered_orders, orders_with_items, product_revenue, freight_revenue, total_sales, average_order_value, sales_growth_rate}`.
- Validation : dates au premier jour du mois, début ≤ fin, intervalle maximal configurable.
- Nulls : croissance `null` sans mois précédent ou précédent nul ; AOV `null` sans commande avec article.
- Pagination : inutile pour la série historique actuelle ; limite temporelle suffisante.
- Tri : uniquement ascendant ou descendant sur `month`, défaut ascendant.
- Performance : filtre poussé sur `sales_month` ; vérifier le plan de la vue.

### 9.4 Catégories

**`GET /api/v1/analytics/categories` — P0**

- Source : `analytics.vw_category_sales`.
- Paramètres : `category`, `limit` (défaut 20, maximum 100), `offset`, `sort_by` autorisé, `sort_order`.
- Réponse : classement avec volumes, montants, prix moyen, part et rang.
- Tri autorisé : `total_sales`, `items_sold`, `total_orders`, `avg_item_price`, `sales_rank`.
- Validation : allowlist stricte des colonnes ; aucune interpolation de nom SQL.
- Nulls : catégorie inconnue rendue comme `unknown`, conformément à la vue.
- Risque : aucune période disponible ; l'API doit l'indiquer dans `meta.scope = "all_time"`.

### 9.5 Vendeurs

**`GET /api/v1/analytics/sellers` — P1**

- Source : `analytics.vw_seller_performance`.
- Paramètres : `state`, `city`, `min_evaluated_orders`, `limit` (maximum 100), `offset`, tri allowlisté.
- Réponse : page de vendeurs et métadonnées de pagination.
- Tri autorisé : ventes, commandes, articles, taux de retard, rang.
- Règle : ne jamais sommer `total_orders` de plusieurs vendeurs pour reconstruire le total global.
- Nulls : `delay_rate` peut être `null` sans commande évaluée.
- Performance : 3 095 vendeurs documentés ; pagination offset acceptable initialement, curseur à envisager si le volume croît.

### 9.6 Livraison mensuelle

**`GET /api/v1/analytics/delivery/monthly` — P0**

- Source : `analytics.vw_delivery_performance`.
- Paramètres : `start_month`, `end_month`, tri temporel.
- Réponse : mois, total, livrées, évaluées, retardées, à temps, inconnues, taux et durées.
- Règle : pour un résumé d'intervalle, recalculer les taux depuis les sommes des comptes.
- Validation : mêmes conventions mensuelles que les ventes.
- Nulls : durées ou taux `null` sans observation.
- Risque : la période représente l'achat, pas la livraison réelle.

### 9.7 Satisfaction mensuelle

**`GET /api/v1/analytics/reviews/monthly` — P1**

- Source : `analytics.vw_customer_satisfaction`.
- Paramètres : `start_month`, `end_month`, tri temporel.
- Réponse : avis, commandes revues, distribution, notes, délais de réponse et taux.
- Règle : taux globaux depuis les sommes des comptes ; grain avis.
- Validation : période de création d'avis ; ne pas la mélanger avec le mois d'achat.
- Nulls : moyennes `null` si absence d'avis.
- Pagination : non requise.

### 9.8 Satisfaction selon livraison

**`GET /api/v1/analytics/delivery-satisfaction` — P1**

- Source : `analytics.vw_delivery_satisfaction`.
- Paramètres : `delivery_status` dans `delayed`, `on_time`, `unknown`.
- Réponse : un maximum de trois groupes avec comptes, note et taux.
- Période : globale uniquement ; aucun filtre de date accepté.
- Nulls : taux `null` sans avis.
- Performance : résultat très petit ; aucun cache nécessaire initialement.

### 9.9 Endpoints différés

| Endpoint candidat | Motif de report | Prérequis |
|---|---|---|
| `/analytics/orders/status` | aucune vue analytique dédiée | requête/vues et validation des statuts |
| `/analytics/payments/methods` | paiement ≠ ventes ; grain transaction | contrat de montant et validation |
| `/analytics/customers/geography` | ambiguïté `customer_id` / `customer_unique_id` | définition métier approuvée |
| `/analytics/products/top` | vue actuelle au grain catégorie | nouvelle requête/vues produit validée |

## 10. Catalogue des endpoints ML expérimentaux

Tous les endpoints ML doivent inclure `experimental_evaluation: "GO"`, `generalization: "NO-GO"`, `production_readiness: "NO-GO"`, `holdout_locked: true` et un avertissement indiquant que les scores ne sont pas des probabilités fiables.

| Méthode et route | Contenu | Source future | Priorité |
|---|---|---|---|
| `GET /api/v1/ml/metadata` | candidat, contrat, neuf features, modèle, politique | snapshot public + [`contract.py`](../src/ml/contract.py) | P1 |
| `GET /api/v1/ml/evaluation/summary` | population et métriques globales figées | rapports Phase 5 / snapshot public | P1 |
| `GET /api/v1/ml/evaluation/monthly` | résultats mensuels mai–août 2018 | snapshot public figé | P2 |
| `GET /api/v1/ml/limitations` | limites, interdictions et statuts | [`PHASE_5_MACHINE_LEARNING.md`](PHASE_5_MACHINE_LEARNING.md) | P1 |

Le snapshot proposé doit être validé humainement, versionné, accompagné de sa version de schéma, du commit source `fc4ebdd`, des chemins documentaires et des hashes de référence. Les tests vérifieront les valeurs exactes sans lire `models/`.

### 10.1 Scoring dynamique

**Décision V1 : ne pas exposer de scoring.**

Un endpoint individuel serait incompatible avec la politique rétrospective Top 10 % mensuelle, qui suppose un lot complet. Il risquerait également de présenter le score brut comme une probabilité. Toute démonstration future exigerait un protocole séparé, un emballage d'artefact déployable, une validation d'entrées, un avertissement non opérationnel et des données indépendantes du holdout. Elle ne fait pas partie des Phases 6.2 à 6.6 proposées ici.

### 10.2 Disponibilité des artefacts

**Constat vérifié dans le dépôt :** `models/` existe localement et est ignoré par Git. Ses artefacts ne sont pas garantis dans un clone, un CI ou un déploiement. Aucun fichier `joblib` n'a été désérialisé pendant cet audit.

Conséquences :

- local : présence possible, mais dépendance runtime interdite pour l'API V1 ;
- tests : utiliser le snapshot versionné et des fixtures synthétiques ;
- déploiement : image reproductible sans `models/` ;
- reproductibilité : publier les résultats historiques, leurs sources et hashes, pas le modèle local.

## 11. Contrats de données

### 11.1 Conventions communes

| Élément | Convention proposée |
|---|---|
| Format | JSON UTF-8, champs `snake_case` |
| Dates | ISO 8601 ; mois représenté par `YYYY-MM-01` |
| Timestamps techniques | UTC avec suffixe `Z` |
| Montants | nombres décimaux BRL à deux décimales + `currency: "BRL"` dans les métadonnées |
| Comptages | entiers ≥ 0 |
| Taux | fractions entre 0 et 1 dans les champs `*_rate` |
| Pourcentages SQL | conversion explicite des points 0–100 vers fraction 0–1 dans le service |
| Valeurs inconnues | JSON `null`, jamais chaîne vide ou zéro implicite |
| Version | préfixe URL `/api/v1` et `schema_version` pour les snapshots ML |

Le backend conserve `Decimal` jusqu'à la sérialisation. La représentation finale en nombre JSON est acceptable pour ces indicateurs analytiques non comptables, sous réserve d'un test de contrat à deux décimales. Si un besoin comptable apparaît, une V2 pourra adopter des centavos entiers ou des chaînes décimales sans casser V1.

### 11.2 Formes de réponse

```json
{
  "data": [],
  "meta": {
    "scope": "all_time",
    "currency": "BRL",
    "generated_at": "2026-01-01T00:00:00Z"
  }
}
```

- KPI : objet `data` unique.
- Série : tableau ordonné et période dans `meta`.
- Classement : tableau, pagination, tri et périmètre global.
- Répartition : catégories explicites et total de référence.
- ML : objet figé avec statut expérimental et provenance.

### 11.3 Pagination et tri

- `limit` par défaut 20, maximum 100 pour classements et tables.
- `offset` initialement pour les vendeurs et catégories ; un curseur stable pourra remplacer l'offset si le volume augmente.
- `sort_by` limité à une allowlist par endpoint.
- ordre secondaire stable sur la clé métier pour éviter les pages non déterministes.
- aucune pagination pour les séries mensuelles ou les trois statuts de livraison.

### 11.4 Erreurs

```json
{
  "error": {
    "code": "data_warehouse_unavailable",
    "message": "The analytics data source is temporarily unavailable.",
    "request_id": "..."
  }
}
```

| HTTP | Usage |
|---:|---|
| 400 | intervalle incohérent ou combinaison métier invalide non couverte par Pydantic |
| 404 | ressource métier ciblée inexistante |
| 422 | validation FastAPI/Pydantic |
| 500 | erreur interne masquée et journalisée |
| 503 | Data Warehouse indisponible ou timeout |

Les réponses ne doivent jamais contenir credentials, DSN, SQL, paramètres sensibles, stack trace ou chemins locaux.

## 12. Configuration et sécurité

### 12.1 Configuration

`Settings` doit valider au démarrage : environnement, hôte/port/base/utilisateur, mot de passe ou secret injecté, taille du pool, timeouts, origines CORS, niveau de log et version d'application. `.env` reste local ; `.env.example` ne contient que des clés vides ou non sensibles.

### 12.2 Accès PostgreSQL

- utilisateur API dédié avec `CONNECT`, `USAGE` sur `analytics` et `SELECT` sur les vues nécessaires ;
- aucun droit `INSERT`, `UPDATE`, `DELETE`, `CREATE` ou accès à `staging` ;
- décider explicitement si les endpoints différés peuvent lire `dw` ;
- `statement_timeout`, timeout de connexion, `pool_pre_ping`, taille de pool bornée et fermeture propre au shutdown ;
- transactions read-only lorsque l'environnement le permet.

### 12.3 Injection et validation

- requêtes SQLAlchemy paramétrées ;
- aucune concaténation de valeurs utilisateur ;
- allowlist pour colonnes de tri ;
- limites maximales et validation des codes État/catégorie ;
- intervalles de dates bornés ;
- messages DB transformés en erreurs génériques.

### 12.4 CORS, authentification et exposition

- local : origines explicites `localhost` du frontend, aucune wildcard avec credentials ;
- public : HTTPS, origine de production stricte, rate limiting au reverse proxy et en-têtes de sécurité ;
- authentification : optionnelle pour une démonstration locale en lecture seule, obligatoire à réévaluer avant exposition publique ou données non publiques ;
- les endpoints ML historiques peuvent rester publics uniquement si le snapshot est approuvé comme non sensible.

### 12.5 Journalisation

Logs JSON structurés avec `request_id`, route normalisée, méthode, statut, durée et catégorie d'erreur. Ne pas journaliser la chaîne de connexion, le corps complet, les paramètres sensibles ou les lignes SQL retournées. Les métriques d'observabilité pourront inclure latence, erreurs et saturation du pool sans activer de monitoring ML opérationnel.

## 13. Performance et scalabilité

1. Les vues sont ordinaires : leurs agrégations sont recalculées par PostgreSQL.
2. Le dataset historique est modéré, mais les plans doivent être mesurés plutôt que supposés rapides.
3. Les filtres doivent être poussés dans SQL, avec résultats bornés et colonnes explicites.
4. Les PK et contraintes uniques fournissent des index de base ; aucun index analytique explicite n'est versionné.
5. Une revue `EXPLAIN (ANALYZE, BUFFERS)` en environnement de test est requise avant tout nouvel index.
6. Aucun cache applicatif complexe en V1. Un cache court ou HTTP (`ETag`, `Cache-Control`) ne sera envisagé qu'après mesure et avec une politique d'invalidation compatible avec la Phase 8.
7. Les résultats ML figés peuvent recevoir un `ETag` déterministe, puisqu'ils sont immuables.
8. Les vues matérialisées sont une option future pour des agrégations coûteuses, avec stratégie d'actualisation explicite ; aucune n'est justifiée ni créée à ce stade.

## 14. Stratégie de tests

### 14.1 Tests unitaires

- validation des périodes, limites, tris et États ;
- ratios de sommes et conversion points de pourcentage → fraction ;
- mapping `NULL` ;
- services testés avec repositories factices ;
- schémas Pydantic et erreurs standardisées ;
- settings sans lecture de secret réel.

### 14.2 Tests API

- application créée avec injection de dépendances ;
- `httpx.AsyncClient` avec transport ASGI ou `TestClient` selon la stratégie retenue ;
- codes 200/400/404/422/500/503 ;
- contrats JSON, OpenAPI et en-têtes ;
- CORS et absence de détails sensibles ;
- pages vides et valeurs nulles.

### 14.3 Tests d'intégration PostgreSQL

- suite opt-in, séparée des tests rapides ;
- compte read-only et base dédiée ou transaction contrôlée ;
- existence des sept vues et colonnes attendues ;
- requêtes des repositories et timeouts ;
- réconciliations ciblées avec [`03_validate_analytics.sql`](../sql/validation/03_validate_analytics.sql) ;
- comportement 503 lorsque PostgreSQL est indisponible.

L'intégration ne doit exécuter ni création de schéma, ni migration, ni chargement ETL automatiquement.

### 14.4 Tests ML

- snapshot conforme au schéma et aux valeurs approuvées ;
- candidat, contrat, statuts et avertissements obligatoires ;
- endpoints sans import de `joblib` ni accès à `models/` ;
- absence de route de scoring ;
- absence d'accès au holdout et de recalcul de métriques ;
- hashes et commit source présents dans la provenance.

### 14.5 Qualité

- tests de contrat OpenAPI ;
- contrôle des liens et exemples de documentation ;
- lint/format/type-check à décider en Phase 6.2 ;
- couverture prioritaire sur services, validation et erreurs, sans objectif artificiel unique.

## 15. Intégration React future

Les contrats doivent être directement exploitables par TanStack Query/Table et Recharts/ECharts :

- séries déjà triées avec champ `month` stable ;
- KPI atomiques avec unités dans `meta` ;
- classements paginés et tri serveur allowlisté ;
- filtres représentés dans `meta.applied_filters` ;
- réponses vides valides (`data: []`) plutôt que 404 pour une recherche sans résultat ;
- erreurs avec `code`, message public et `request_id` ;
- taux en fractions pour le formatage frontend ;
- OpenAPI utilisé pour générer ou vérifier les types TypeScript.

Les filtres ne doivent pas donner l'illusion d'une jointure impossible. Une période de ventes ne filtrera pas les catégories ou vendeurs globaux tant que les vues ne possèdent pas cette dimension. Le frontend devra afficher `scope: all_time` pour ces ressources.

## 16. Roadmap Phase 6.2 — Backend Foundation

### Objectif

Créer le squelette FastAPI, la configuration, le pool PostgreSQL, les health checks, les erreurs et les premiers tests sans endpoint métier.

### Fichiers envisagés

- `src/api/main.py`, `core/config.py`, `core/database.py`, `core/errors.py`, `core/logging.py` ;
- `src/api/routers/health.py`, dépendance DB ;
- `tests/api/unit/`, `tests/api/integration/` ;
- dépendances API figées.

### Tests et acceptation

- démarrage avec configuration valide, échec clair sans configuration ;
- liveness sans DB et readiness avec DB ;
- pool fermé au shutdown ;
- aucune fuite de DSN ;
- tests unitaires sans PostgreSQL, intégration opt-in read-only.

### Risques

Compatibilité des versions, choix du packaging, disponibilité d'un compte read-only et comportement Windows/Uvicorn.

## 17. Roadmap Phase 6.3 — Analytics API

### Objectif

Implémenter repositories, services et endpoints fondés sur les sept vues existantes.

### Fichiers envisagés

- routers Analytics ;
- schémas et services Analytics ;
- repository SQLAlchemy Core ;
- tests unitaires, API, contrats et intégration.

### Tests et acceptation

- overview conforme aux KPI validés ;
- séries chronologiques triées ;
- ratios calculés depuis numérateurs/dénominateurs ;
- filtres et tris paramétrés ;
- limites et erreurs documentées ;
- douze réconciliations SQL toujours cohérentes dans l'environnement de test.

### Risques

Coût des vues, confusion des périodes, agrégats globaux non filtrables et tentation de reconstruire des jointures entre grains incompatibles.

## 18. Roadmap Phase 6.4 — Experimental ML API

### Objectif

Publier uniquement les métadonnées, résultats historiques et limitations de Phase 5.

### Fichiers envisagés

- snapshot `phase_5_publication_v1.json` approuvé ;
- schémas, service et routers ML historiques ;
- tests de valeurs, provenance, avertissements et immutabilité.

### Tests et acceptation

- aucune dépendance à `models/` ;
- aucune désérialisation ou prédiction ;
- statuts GO / NO-GO / NO-GO exacts ;
- holdout verrouillé et avertissements présents ;
- valeurs identiques aux rapports autoritatifs.

### Risques

Dérive documentaire, présentation trompeuse des scores et ajout prématuré d'un endpoint de scoring.

## 19. Roadmap Phases 6.5 et 6.6

### Phase 6.5 — Quality & Integration

**Objectif :** durcir contrats, sécurité, performance et intégration.

- Fichiers : tests de contrat, intégration, configuration de qualité et documentation technique ciblée.
- Dépendances : aucune nouvelle sans justification ; outils de qualité à approuver.
- Tests : OpenAPI, CORS, timeouts, erreurs, plans SQL, concurrence raisonnable, absence de secrets.
- Acceptation : suite rapide sans DB, suite intégration opt-in, latences mesurées, risques résiduels documentés.
- Risques : tests dépendants de données locales, optimisation prématurée et différences d'environnement.

### Phase 6.6 — Documentation & Delivery

**Objectif :** consolider OpenAPI, README, rapport Phase 6 et préparation Git.

- Fichiers : documentation API, exemples sans secrets, mise à jour README et rapport de clôture.
- Tests : liens, exemples, OpenAPI, état Git et audit des fichiers sensibles.
- Acceptation : documentation reproductible, endpoints et limites exacts, aucun artefact local versionné.
- Risques : documentation désynchronisée et publication accidentelle de configuration locale.

## 20. Risques, décisions ouvertes et critères d'acceptation

### 20.1 Risques principaux

| Risque | Impact | Réponse proposée |
|---|---|---|
| Confondre ventes et revenu comptable | KPI trompeur | nom, description et source explicites |
| Moyenner des taux mensuels | résultat faux | ratios de sommes dans les services |
| Croiser des vues déconnectées | double comptage | endpoints séparés et scopes explicites |
| Compte DB trop privilégié | sécurité | rôle read-only dédié |
| SQL ou tri injecté | sécurité | paramètres + allowlists |
| Vues lentes | latence | mesure, bornes, plans, index seulement après preuve |
| Dépendance à `models/` | déploiement non reproductible | snapshot ML versionné |
| Score présenté comme probabilité | mauvaise décision | aucune route de scoring V1 |
| Réutilisation du holdout | invalidation scientifique | tests d'absence d'accès et règle permanente |
| Filtre temporel trompeur | incohérence UI | périodes nommées et `scope` retourné |

### 20.2 Décisions ouvertes avant Phase 6.2

1. Environnement cible : local uniquement, démonstration hébergée ou service public.
2. Politique d'authentification avant exposition publique.
3. Création et droits exacts du rôle PostgreSQL read-only.
4. Format monétaire JSON final : nombre décimal V1 ou centavos/chaîne.
5. Sémantique temporelle des timestamps sans fuseau ; les mois `DATE` ne sont pas bloquants.
6. Stratégie de dépendances et outils qualité.
7. Autorisation éventuelle de nouvelles vues pour commandes, paiements, clients et produits.
8. Budget de latence et charge cible pour confirmer l'accès synchrone.

### 20.3 Critères d'acceptation de l'architecture

- séparation nette Analytics / ML historique ;
- aucune logique SQL dans les routers ;
- accès PostgreSQL en lecture seule, poolé et borné ;
- contrats JSON et erreurs uniformes ;
- traçabilité de chaque KPI vers un SQL versionné ;
- aucune moyenne de taux préagrégés ;
- aucun filtre transversal non soutenu par les données ;
- tests rapides indépendants de PostgreSQL et intégration opt-in ;
- aucune dépendance runtime aux datasets, modèles ou holdout ;
- aucune route de scoring ML dans V1 ;
- documentation OpenAPI et contrats adaptés au futur React ;
- vérification runtime de la base avant livraison de Phase 6.2.

## 21. Recommandation finale

### GO WITH CONDITIONS

Le socle SQL est cohérent, documenté et déjà consommé par Power BI. Il permet de concevoir un MVP Analytics robuste sans modifier le Data Warehouse. La conception peut passer en Phase 6.2 après validation humaine des décisions ouvertes et des contrats proposés.

Les conditions bloquantes avant toute implémentation métier sont :

1. approuver le périmètre des endpoints et leurs unités ;
2. fournir un accès PostgreSQL dédié en lecture seule pour les tests d'intégration ;
3. vérifier statiquement puis en base les sept vues sans migration ;
4. approuver les dépendances et la stratégie synchrone ;
5. maintenir l'API ML limitée aux résultats historiques figés ;
6. ne jamais réouvrir le holdout ni présenter le candidat comme production-ready.

## 22. Sources autoritatives

- Data Warehouse : [`PHASE_3_DATA_WAREHOUSE.md`](PHASE_3_DATA_WAREHOUSE.md), [`sql/warehouse/`](../sql/warehouse/), [`sql/validation/02_validate_warehouse.sql`](../sql/validation/02_validate_warehouse.sql).
- Analytics : [`PHASE_4_SQL_ANALYTICS_BI.md`](PHASE_4_SQL_ANALYTICS_BI.md), [`sql/analytics/`](../sql/analytics/), [`sql/validation/03_validate_analytics.sql`](../sql/validation/03_validate_analytics.sql).
- ML : [`PHASE_5_MACHINE_LEARNING.md`](PHASE_5_MACHINE_LEARNING.md), [`PHASE_5_DOCUMENTATION_AUDIT.md`](PHASE_5_DOCUMENTATION_AUDIT.md), [`PHASE_5_5_FINAL_HOLDOUT_EVALUATION.md`](PHASE_5_5_FINAL_HOLDOUT_EVALUATION.md), [`src/ml/contract.py`](../src/ml/contract.py).
- Projet : [`README.md`](../README.md), [`requirements.txt`](../requirements.txt), [`.env.example`](../.env.example).

---

**Fin de la Phase 6.1.** Aucun code FastAPI n'est implémenté. La Phase 6.2 ne doit commencer qu'après validation explicite de cette architecture.
