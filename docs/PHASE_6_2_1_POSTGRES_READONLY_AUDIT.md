# Phase 6.2.1 — Audit PostgreSQL en lecture seule et préparation du provisionnement

> **Périmètre : Étape A — audit, revue de sécurité et préparation SQL uniquement.**
> Aucun rôle, privilège, objet PostgreSQL, fichier FastAPI ou paramètre local n'a été créé, modifié ou exécuté pendant cette étape.

## 1. Synthèse

Le dépôt confirme statiquement une cible documentée `localhost:5432/ecommerce_dw`, trois schémas (`staging`, `dw`, `analytics`) et sept vues analytiques ordinaires définies par les scripts de [`sql/analytics/`](../sql/analytics/). Les scripts et la documentation utilisent historiquement `ecommerce_user` pour créer le Data Warehouse et la couche Analytics. Ce compte est un compte de construction/ETL potentiel et ne doit pas être réutilisé par FastAPI.

Le futur rôle `ecommerce_api_readonly` doit recevoir directement et uniquement :

- `CONNECT` sur la base cible confirmée ;
- `USAGE` sur `analytics` ;
- `SELECT` sur les sept vues explicitement approuvées ;
- aucune appartenance à un rôle ;
- aucun accès direct à `dw` ou `staging` ;
- aucun droit d'écriture, de création ou d'administration.

Les définitions versionnées ne fixent ni propriétaire explicite des vues, ni option `security_invoker`, ni ACL. Elles ne suffisent donc pas à prouver l'état réel des propriétaires, des privilèges accordés via `PUBLIC`, des appartenances à des rôles, des options de sécurité ou de l'existence du rôle API. Une vue PostgreSQL ordinaire utilise par défaut les privilèges de son propriétaire pour ses relations sous-jacentes ; si une vue réelle est configurée avec `security_invoker=true`, l'accès aux seules vues ne suffira pas. Accorder alors un accès direct à `dw` violerait le contrat attendu : ce cas doit bloquer le provisionnement et faire l'objet d'une décision séparée.

**Audit PostgreSQL réel : NON EXÉCUTÉ.** Aucun identifiant d'audit explicitement autorisé n'a été fourni. Le fichier local `.env` existe mais n'a pas été lu, conformément à la mission ; aucune variable PostgreSQL n'est injectée dans le processus ; `psql` et `pg_isready` ne sont pas disponibles dans le `PATH`. Psycopg permettrait techniquement une connexion, mais cela ne constitue pas une autorisation d'utiliser les identifiants ETL ou administrateur.

**Recommandation : GO WITH CONDITIONS pour passer à l'Étape B, pas pour exécuter immédiatement le script.** Les conditions bloquantes sont : audit réel des métadonnées par un opérateur autorisé, confirmation de la base et de sa version, vérification des ACL `PUBLIC`, des propriétaires et de `security_invoker`, confirmation de l'absence d'appartenances larges à des rôles, puis approbation humaine du script proposé.

### 1.1 Légende de preuve

| Niveau | Signification |
|---|---|
| Constat dépôt | Lu directement dans un fichier du dépôt pendant cette étape |
| Documentation historique | Résultat consigné par une phase validée, non revérifié dans PostgreSQL ici |
| Constat environnement | Vérification locale non sensible, sans connexion PostgreSQL |
| Inconnu sur l'instance | Doit être vérifié dans les catalogues de l'instance cible |
| Proposition | Plan ou commande préparée, non exécutée |

## 2. Objectif et périmètre

Cette étape prépare un accès PostgreSQL minimal pour la fondation FastAPI de Phase 6.2. Elle ne provisionne pas le rôle et ne teste pas l'intégration.

Inclus :

- inventaire statique de la configuration PostgreSQL ;
- traçabilité des sept vues, de leurs colonnes et dépendances ;
- analyse du modèle de sécurité des vues ;
- matrice de privilèges minimaux ;
- requêtes d'audit réel à exécuter ultérieurement ;
- script de provisionnement proposé, sans secret ;
- plans de validation PostgreSQL et FastAPI.

Exclus :

- connexion réelle avec un compte ETL ou administrateur ;
- lecture de `.env` ou d'un secret ;
- exécution de `CREATE ROLE`, `ALTER ROLE`, `GRANT` ou `REVOKE` ;
- requête métier sur les vues ou tables ;
- test d'intégration API ;
- modification du code, de SQL, de Power BI, du ML ou des documents Phase 6.1/6.2.

## 3. État Git initial

État constaté avant l'audit :

```text
Branch: main
HEAD: fc4ebdd feat(ml): complete experimental delivery delay modeling phase
Index: empty

 M .env.example
 M powerbi/ecommerce_data_intelligence.Report/definition/pages/pages.json
?? docs/PHASE_6_1_BACKEND_ARCHITECTURE.md
?? docs/PHASE_6_2_BACKEND_FOUNDATION.md
?? requirements-api.txt
?? src/api/
?? tests/api/
```

Ces changements sont préexistants et ont été traités comme protégés. La présence de `.env` a été constatée uniquement par son nom ; son contenu n'a pas été lu.

## 4. Sources inspectées

| Source | Usage | Niveau de preuve |
|---|---|---|
| [`AGENTS.md`](../AGENTS.md) | invariants projet, PostgreSQL, Power BI, ML et Git | Constat dépôt |
| [`README.md`](../README.md) | commandes historiques et convention `ecommerce_user` | Constat dépôt |
| [`PHASE_3_DATA_WAREHOUSE.md`](PHASE_3_DATA_WAREHOUSE.md) | architecture, volumes et base documentée | Documentation historique |
| [`PHASE_4_SQL_ANALYTICS_BI.md`](PHASE_4_SQL_ANALYTICS_BI.md) | grains, KPI, validation et connexion Power BI | Documentation historique |
| [`PHASE_6_1_BACKEND_ARCHITECTURE.md`](PHASE_6_1_BACKEND_ARCHITECTURE.md) | architecture et contrat en lecture seule | Constat dépôt non suivi |
| [`PHASE_6_2_BACKEND_FOUNDATION.md`](PHASE_6_2_BACKEND_FOUNDATION.md) | configuration d'exécution et test activé explicitement | Constat dépôt non suivi |
| [`sql/01_create_schemas.sql`](../sql/01_create_schemas.sql) | création et propriété documentée de `staging`/`dw` | Constat dépôt |
| [`sql/analytics/`](../sql/analytics/) | définitions exactes des sept vues | Constat dépôt |
| [`src/api/core/config.py`](../src/api/core/config.py) | DSN, validation et compatibilité ETL | Constat dépôt non suivi |
| [`src/api/core/database.py`](../src/api/core/database.py) | moteur, pool, délais d'expiration et lecture seule applicative | Constat dépôt non suivi |
| [`src/api/dependencies/database.py`](../src/api/dependencies/database.py) | ressource applicative unique | Constat dépôt non suivi |
| [`src/api/routers/health.py`](../src/api/routers/health.py) | disponibilité par `SELECT 1` | Constat dépôt non suivi |
| [`tests/api/test_integration_postgres.py`](../tests/api/test_integration_postgres.py) | test DB activé explicitement | Constat dépôt non suivi |
| Sept partitions TMDL | cible Power BI sans identifiants versionnés | Constat dépôt |

Les fichiers de données, modèles ML, résultats du holdout et `.env` n'ont pas été consultés.

## 5. Configuration PostgreSQL identifiée

### 5.1 Valeurs et niveau de certitude

| Élément | Valeur | Source | Certitude |
|---|---|---|---|
| Base | `ecommerce_dw` | `AGENTS.md`, README, Phases 3/4/6, partitions TMDL | Cible documentée cohérente, non vérifiée sur l'instance |
| Hôte | `localhost` | `AGENTS.md`, README, TMDL | Cible locale documentée, non vérifiée sur l'instance |
| Port | `5432` | `AGENTS.md`, README, TMDL | Port documenté, non vérifié sur l'instance |
| Schémas | `staging`, `dw`, `analytics` | SQL et documentation | Définitions confirmées dans le dépôt |
| Rôle historique | `ecommerce_user` | README et `AUTHORIZATION` SQL | Convention de construction, droits réels inconnus |
| Rôle API cible | `ecommerce_api_readonly` | mission et Phase 6.2 | Proposition, existence inconnue |
| Version PostgreSQL | `18.1` | rapport Phase 3 | Historique seulement, non vérifiée sur l'instance |
| Authentification | mot de passe via variables locales/DSN | chargeur ETL et configuration API | Mécanisme applicatif constaté ; `pg_hba.conf` inconnu |

Le nom `ecommerce_dw` n'est pas déduit d'un seul exemple : il est concordant dans les instructions, la documentation, les commandes README et les sept partitions Power BI. Il reste néanmoins une cible documentaire tant que `current_database()` n'a pas été vérifié sur l'instance autorisée.

### 5.2 Configuration API déjà préparée

La fondation FastAPI :

- accepte `DATABASE_URL` au format PostgreSQL/Psycopg 3 ;
- conserve les anciennes variables `DB_*` uniquement pour la compatibilité locale ;
- exige `DATABASE_URL` en production ;
- crée un moteur SQLAlchemy unique par application ;
- borne le pool à 5 connexions permanentes + 5 en débordement ;
- utilise `connect_timeout=5`, `pool_timeout=10`, `statement_timeout=5000` ;
- transmet `default_transaction_read_only=on` à chaque connexion ;
- masque paramètres et secrets dans les journaux.

Ces protections sont une défense en profondeur. Elles ne remplacent pas les ACL PostgreSQL : un client qui désactive sa transaction en lecture seule pourrait écrire si le rôle possédait des droits d'écriture.

## 6. Schémas et propriété statique

| Schéma | Définition | Propriétaire statiquement identifiable | Contrat API |
|---|---|---|---|
| `staging` | `CREATE SCHEMA ... AUTHORIZATION ecommerce_user` | `ecommerce_user` dans le script | aucun accès |
| `dw` | `CREATE SCHEMA ... AUTHORIZATION ecommerce_user` | `ecommerce_user` dans le script | aucun accès direct |
| `analytics` | `CREATE SCHEMA IF NOT EXISTS analytics` | rôle ayant créé le schéma, probablement `ecommerce_user` selon le README, mais non prouvé | `USAGE` seulement |

Les tables `staging` et `dw` n'ont pas de clause `OWNER TO`; un nouvel objet appartient donc au rôle qui exécute le `CREATE TABLE`. Les commandes documentées utilisent `ecommerce_user`, mais un objet préexistant ou recréé par un autre opérateur peut avoir un autre propriétaire. `CREATE OR REPLACE VIEW` ne constitue pas une preuve actuelle de propriété.

Le dépôt ne contient aucun `GRANT`, `REVOKE`, `ALTER DEFAULT PRIVILEGES`, `security_invoker`, `security_barrier` ou configuration RLS. Cette absence signifie « non géré dans le dépôt », pas « absent de l'instance ».

## 7. Inventaire des sept vues analytiques

### 7.1 Colonnes, dépendances et jointures

| Vue et source | Colonnes exposées | Relations sous-jacentes et jointures |
|---|---|---|
| `analytics.vw_global_kpis` — [`01_create_global_kpis.sql`](../sql/analytics/01_create_global_kpis.sql) | `total_orders`, `delivered_orders`, `orders_with_items`, `total_sales`, `total_product_revenue`, `total_freight`, `avg_order_value`, `total_payments`, `delayed_orders`, `delay_rate`, `avg_delivery_days`, `total_reviews`, `avg_review_score`, `satisfaction_rate` | quatre agrégats indépendants sur `dw.fact_orders`, `dw.fact_order_items`, `dw.fact_payments`, `dw.fact_reviews`, combinés par `CROSS JOIN` |
| `analytics.vw_monthly_sales` — [`02_create_monthly_sales.sql`](../sql/analytics/02_create_monthly_sales.sql) | `sales_month`, `total_orders`, `delivered_orders`, `orders_with_items`, `product_revenue`, `freight_revenue`, `total_sales`, `avg_order_value`, `sales_growth_pct` | `dw.fact_orders`, `dw.fact_order_items`; jointure `order_key`; calendrier `generate_series` et fenêtres |
| `analytics.vw_category_sales` — [`03_create_category_sales.sql`](../sql/analytics/03_create_category_sales.sql) | `category_name`, `items_sold`, `total_orders`, `distinct_products`, `product_revenue`, `freight_revenue`, `total_sales`, `avg_item_price`, `sales_share_pct`, `sales_rank` | `dw.fact_order_items` + `dw.dim_product`, jointure `product_key`; agrégats et fenêtre |
| `analytics.vw_seller_performance` — [`04_create_seller_performance.sql`](../sql/analytics/04_create_seller_performance.sql) | `seller_id`, `seller_city`, `seller_state`, `total_orders`, `items_sold`, `product_revenue`, `freight_revenue`, `total_sales`, `avg_order_value`, `delivered_orders`, `evaluated_orders`, `delayed_orders`, `delay_rate`, `sales_share_pct`, `sales_rank` | `dw.fact_order_items` préagrégé par vendeur/commande, puis `dw.dim_seller` et `dw.fact_orders` par `seller_key`/`order_key` |
| `analytics.vw_delivery_performance` — [`05_create_delivery_performance.sql`](../sql/analytics/05_create_delivery_performance.sql) | `purchase_month`, `total_orders`, `delivered_orders`, `evaluated_orders`, `delayed_orders`, `on_time_orders`, `unknown_delivery_status`, `delay_rate`, `on_time_rate`, `avg_delivery_days`, `avg_delivery_delay_days` | agrégation de `dw.fact_orders` par mois d'achat |
| `analytics.vw_customer_satisfaction` — [`06_create_customer_satisfaction.sql`](../sql/analytics/06_create_customer_satisfaction.sql) | `review_month`, `total_reviews`, `reviewed_orders`, `positive_reviews`, `negative_reviews`, `neutral_reviews`, `avg_review_score`, `avg_response_days`, `reviews_with_message`, `reviews_for_delayed_orders`, `reviews_for_on_time_orders`, `satisfaction_rate`, `dissatisfaction_rate`, `message_rate` | `dw.fact_reviews` + `dw.fact_orders`, jointure `order_key`; agrégation par mois de création d'avis |
| `analytics.vw_delivery_satisfaction` — [`07_create_delivery_satisfaction.sql`](../sql/analytics/07_create_delivery_satisfaction.sql) | `delivery_status`, `total_reviews`, `reviewed_orders`, `avg_review_score`, `positive_reviews`, `negative_reviews`, `satisfaction_rate`, `dissatisfaction_rate` | `dw.fact_reviews` + `dw.fact_orders`, jointure `order_key`; agrégation par statut dérivé |

### 7.2 Type, fonctions et sensibilité

Les sept scripts utilisent `CREATE OR REPLACE VIEW`, jamais `CREATE MATERIALIZED VIEW`. Ils définissent donc des vues ordinaires dans le dépôt. Le type réel `relkind='v'` doit encore être confirmé sur l'instance.

Les expressions appellent uniquement des fonctions/opérateurs PostgreSQL intégrés (`COUNT`, `SUM`, `AVG`, `ROUND`, `DATE_TRUNC`, `TO_DATE`, `GENERATE_SERIES`, fenêtres, filtres et `NULLIF`). Aucune fonction métier personnalisée n'apparaît dans les définitions versionnées. Une comparaison entre les catalogues et la définition réelle reste nécessaire pour exclure une dérive de l'instance.

Les vues exposent des agrégats. `vw_seller_performance` expose aussi des identifiants, villes et États de vendeurs. Aucune vue n'expose directement un identifiant client, un texte d'avis, une adresse ou une coordonnée GPS. Cela réduit la sensibilité, sans supprimer la nécessité d'une politique d'accès.

### 7.3 Risques de performance

| Vue | Risque statique | Mesure future |
|---|---|---|
| `vw_global_kpis` | quatre scans/agrégats de faits | mesurer latence et plan, éviter appels répétés |
| `vw_monthly_sales` | deux agrégats, jointure, calendrier et fenêtre | pousser période en SQL et vérifier le plan |
| `vw_category_sales` | agrégation complète + deux fenêtres | limiter/ordonner côté SQL, mesurer Top N |
| `vw_seller_performance` | préagrégation vendeur-commande + jointures + fenêtres | appliquer filtres/limites et budget de latence |
| `vw_delivery_performance` | scan/agrégation de commandes | faible volume historique, plan à confirmer |
| `vw_customer_satisfaction` | jointure avis-commandes + agrégation | filtre période et plan à confirmer |
| `vw_delivery_satisfaction` | jointure globale avis-commandes | petit résultat, calcul sous-jacent non matérialisé |

Le volume historique documenté est modéré, mais les vues sont recalculées à chaque requête. Aucun index analytique explicite n'est versionné au-delà des index implicites des PK/contraintes uniques. Aucun changement de performance n'est autorisé dans cette étape.

## 8. Sécurité des vues PostgreSQL

### 8.1 Comportement attendu

Par défaut, une vue ordinaire est évaluée avec les privilèges de son propriétaire pour l'accès aux relations sous-jacentes. Le rôle appelant doit alors disposer de `USAGE` sur le schéma de la vue et de `SELECT` sur la vue, sans `SELECT` direct sur `dw`.

Depuis les versions PostgreSQL qui prennent en charge `security_invoker`, une vue peut demander que les permissions sur les relations sous-jacentes soient vérifiées avec l'utilisateur appelant. Aucun script du dépôt n'active cette option. Toutefois, seule l'inspection de `pg_class.reloptions` sur l'instance peut confirmer que les objets réels n'ont pas été modifiés.

### 8.2 Conditions nécessaires

Pour respecter le contrat sans accès direct à `dw` :

1. les sept objets réels doivent être des vues ordinaires ;
2. `security_invoker` doit être absent ou `false` ;
3. leurs propriétaires doivent posséder les droits requis sur les relations sous-jacentes ;
4. les définitions réelles doivent correspondre aux scripts approuvés ;
5. aucune fonction non approuvée ou `SECURITY DEFINER` dangereuse ne doit être introduite ;
6. le rôle API ne doit ni posséder les vues/schémas, ni être membre d'un rôle propriétaire.

Si une vue est `security_invoker=true`, le provisionnement proposé est **bloqué**. Les options acceptables seraient une revue séparée de la vue ou une nouvelle couche d'exposition approuvée. Accorder `USAGE`/`SELECT` sur `dw` pour contourner le problème n'est pas autorisé par le présent contrat.

### 8.3 RLS et propriété

Les scripts ne configurent pas de Row-Level Security. L'état réel de `relrowsecurity`/`relforcerowsecurity` doit être audité. Un propriétaire d'objet bénéficie de pouvoirs implicites qui ne sont pas visibles comme un simple `GRANT`; le rôle API ne doit donc être propriétaire d'aucun objet exposé.

## 9. Audit PostgreSQL réel

### Audit PostgreSQL réel : NON EXÉCUTÉ

Raisons vérifiables :

- aucun compte d'audit en lecture seule explicitement autorisé n'a été fourni ;
- aucune variable `DATABASE_URL`, `DB_*` ou `PG*` de connexion n'est présente dans le processus ;
- `.env` est local et potentiellement sensible : son contenu n'a pas été lu ;
- réutiliser automatiquement `ecommerce_user` contredirait la séparation ETL/API ;
- `psql` et `pg_isready` ne sont pas disponibles dans le `PATH` ;
- l'absence de ces clients n'autorise pas l'utilisation de Psycopg avec des secrets non approuvés.

Confirmé statiquement : cible documentée, schémas/scripts, sept noms, colonnes et dépendances, configuration applicative en lecture seule.

Inconnu : instance/version actuelles, rôle API, propriétaires réels, options des vues, ACL directes/publiques/héritées, privilèges par défaut, droits `TEMP`/`CREATE`, RLS, méthode `pg_hba.conf`, état et latence des vues.

### 9.1 Pack de requêtes de métadonnées à autoriser ultérieurement

Ces requêtes ne lisent aucune ligne métier. Elles sont proposées, pas exécutées.

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';
SET LOCAL lock_timeout = '2s';

SELECT
    current_database() AS database_name,
    current_user AS audit_user,
    current_setting('server_version') AS server_version,
    inet_server_port() AS server_port;

SELECT
    n.nspname AS schema_name,
    pg_get_userbyid(n.nspowner) AS schema_owner,
    n.nspacl
FROM pg_namespace AS n
WHERE n.nspname IN ('staging', 'dw', 'analytics', 'public')
ORDER BY n.nspname;

SELECT
    n.nspname AS schema_name,
    c.relname AS object_name,
    c.relkind,
    pg_get_userbyid(c.relowner) AS object_owner,
    c.reloptions,
    c.relrowsecurity,
    c.relforcerowsecurity
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname = 'analytics'
  AND c.relname IN (
      'vw_global_kpis',
      'vw_monthly_sales',
      'vw_category_sales',
      'vw_seller_performance',
      'vw_delivery_performance',
      'vw_customer_satisfaction',
      'vw_delivery_satisfaction'
  )
ORDER BY c.relname;

SELECT
    table_schema,
    table_name,
    column_name,
    ordinal_position,
    data_type,
    is_nullable
FROM information_schema.columns
WHERE table_schema = 'analytics'
  AND table_name LIKE 'vw_%'
ORDER BY table_name, ordinal_position;

SELECT schemaname, viewname, viewowner, definition
FROM pg_views
WHERE schemaname = 'analytics'
  AND viewname IN (
      'vw_global_kpis',
      'vw_monthly_sales',
      'vw_category_sales',
      'vw_seller_performance',
      'vw_delivery_performance',
      'vw_customer_satisfaction',
      'vw_delivery_satisfaction'
  )
ORDER BY viewname;

SELECT DISTINCT
    view_ns.nspname AS view_schema,
    view_class.relname AS view_name,
    ref_ns.nspname AS referenced_schema,
    ref_class.relname AS referenced_object,
    ref_class.relkind AS referenced_kind
FROM pg_rewrite AS rewrite
JOIN pg_class AS view_class ON view_class.oid = rewrite.ev_class
JOIN pg_namespace AS view_ns ON view_ns.oid = view_class.relnamespace
JOIN pg_depend AS dependency
  ON dependency.classid = 'pg_rewrite'::regclass
 AND dependency.objid = rewrite.oid
 AND dependency.refclassid = 'pg_class'::regclass
JOIN pg_class AS ref_class ON ref_class.oid = dependency.refobjid
JOIN pg_namespace AS ref_ns ON ref_ns.oid = ref_class.relnamespace
WHERE view_ns.nspname = 'analytics'
  AND view_class.relname IN (
      'vw_global_kpis',
      'vw_monthly_sales',
      'vw_category_sales',
      'vw_seller_performance',
      'vw_delivery_performance',
      'vw_customer_satisfaction',
      'vw_delivery_satisfaction'
  )
  AND ref_class.oid <> view_class.oid
ORDER BY view_name, referenced_schema, referenced_object;

SELECT
    rolname,
    rolsuper,
    rolinherit,
    rolcreaterole,
    rolcreatedb,
    rolcanlogin,
    rolreplication,
    rolbypassrls,
    rolconnlimit,
    rolvaliduntil
FROM pg_roles
WHERE rolname = 'ecommerce_api_readonly';

SELECT
    member.rolname AS member_name,
    parent.rolname AS granted_role,
    m.admin_option
FROM pg_auth_members AS m
JOIN pg_roles AS member ON member.oid = m.member
JOIN pg_roles AS parent ON parent.oid = m.roleid
WHERE member.rolname = 'ecommerce_api_readonly'
ORDER BY parent.rolname;

COMMIT;
```

Ne pas sélectionner `pg_authid`, les empreintes de mots de passe ou une chaîne de connexion.

### 9.2 Requêtes ACL sans données métier

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';

SELECT
    d.datname AS object_name,
    CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
         ELSE pg_get_userbyid(acl.grantee) END AS grantee,
    acl.privilege_type,
    acl.is_grantable
FROM pg_database AS d
CROSS JOIN LATERAL aclexplode(
    COALESCE(d.datacl, acldefault('d', d.datdba))
) AS acl
WHERE d.datname = current_database()
ORDER BY grantee, acl.privilege_type;

SELECT
    n.nspname AS object_name,
    CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
         ELSE pg_get_userbyid(acl.grantee) END AS grantee,
    acl.privilege_type,
    acl.is_grantable
FROM pg_namespace AS n
CROSS JOIN LATERAL aclexplode(
    COALESCE(n.nspacl, acldefault('n', n.nspowner))
) AS acl
WHERE n.nspname IN ('public', 'staging', 'dw', 'analytics')
ORDER BY n.nspname, grantee, acl.privilege_type;

SELECT
    n.nspname || '.' || c.relname AS object_name,
    CASE WHEN acl.grantee = 0 THEN 'PUBLIC'
         ELSE pg_get_userbyid(acl.grantee) END AS grantee,
    acl.privilege_type,
    acl.is_grantable
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
CROSS JOIN LATERAL aclexplode(
    COALESCE(c.relacl, acldefault('r', c.relowner))
) AS acl
WHERE n.nspname IN ('staging', 'dw', 'analytics')
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
ORDER BY object_name, grantee, acl.privilege_type;

SELECT
    defaclrole::regrole AS owner_role,
    COALESCE(n.nspname, '<all schemas>') AS schema_name,
    defaclobjtype,
    defaclacl
FROM pg_default_acl AS d
LEFT JOIN pg_namespace AS n ON n.oid = d.defaclnamespace
ORDER BY d.defaclrole::regrole::text, schema_name, defaclobjtype;

COMMIT;
```

## 10. Matrice des privilèges minimaux

| Objet | Privilège | Nécessaire | Justification | Risque / condition |
|---|---|---:|---|---|
| Base cible confirmée | `CONNECT` direct | oui | ouvrir les connexions SQLAlchemy | `PUBLIC CONNECT` peut déjà l'accorder à tous ; à auditer |
| Base cible | `TEMPORARY` | non | aucune table temporaire requise | souvent accordé à `PUBLIC`; impossible de créer un refus par rôle |
| Schéma `analytics` | `USAGE` direct | oui | résoudre les sept noms de vues | ne pas accorder `CREATE` |
| Sept vues approuvées | `SELECT` direct | oui | contrat analytique futur | privilèges explicites, pas `ALL TABLES` |
| Schéma `dw` | aucun | non | interdit l'accès atomique direct | vérifier `PUBLIC`, appartenances et propriété |
| Tables/vues `dw` | aucun | non | les droits des propriétaires des vues doivent suffire | bloquant si `security_invoker=true` |
| Schéma `staging` | aucun | non | couche d'ingestion hors API | vérifier `PUBLIC`, appartenances et propriété |
| Tables `staging` | aucun | non | données intermédiaires non exposées | aucun `SELECT`, aucune écriture |
| Schéma `public` | aucun `CREATE` effectif | non | empêcher des objets arbitraires | état dépend de la version/upgrade et des ACL `PUBLIC` |
| Toute table/vue | `INSERT/UPDATE/DELETE/TRUNCATE` | non | API strictement en lecture seule | privilèges rôle + héritage + `PUBLIC` à vérifier |
| Toute séquence | `USAGE/UPDATE` | non | aucune écriture | vérifier ACL publiques/défaut |
| Fonctions métier | `EXECUTE` | non identifié | aucune fonction personnalisée dans les vues versionnées | `PUBLIC EXECUTE` est courant ; confirmer qu'aucune fonction personnalisée n'est appelée |
| Création de base/rôle | attributs `CREATEDB/CREATEROLE` | non | non administratif | rôle en `NOCREATEDB NOCREATEROLE` |
| Bypass sécurité | `SUPERUSER/REPLICATION/BYPASSRLS` | non | séparation stricte | attributs explicitement négatifs |
| Appartenance | aucune | non | évite l'héritage ou `SET ROLE` | vérifier `pg_auth_members` |
| Propriété | aucun objet | non | le propriétaire possède des pouvoirs implicites | vérifier les propriétaires dans les catalogues |

### 10.1 Limite structurelle de `PUBLIC`

PostgreSQL ne possède pas de `DENY` individuel prioritaire sur un droit accordé à `PUBLIC`. Si `PUBLIC` possède `TEMPORARY` sur la base, `CREATE` sur un schéma, `USAGE` sur `dw`/`staging` ou `SELECT` sur leurs objets, un simple `REVOKE ... FROM ecommerce_api_readonly` ne neutralise pas ce droit.

Toute révocation à `PUBLIC` peut affecter Power BI, l'ETL et d'autres consommateurs. Elle est donc exclue du script proposé tant qu'un audit d'impact n'a pas été approuvé. Un droit public incompatible constitue une condition bloquante, pas une permission de corriger globalement l'instance.

## 11. État du rôle `ecommerce_api_readonly`

**Inconnu sur l'instance.** Aucun rôle n'est créé ou référencé dans les scripts SQL actuels. Son existence, ses attributs, appartenances et privilèges ne peuvent pas être déduits du dépôt.

Décision de sécurité :

- si le rôle n'existe pas, utiliser le chemin de création minimale proposé ;
- s'il existe, arrêter avant toute modification ;
- auditer ses attributs, appartenances, privilèges accordés, propriétés et paramètres de rôle/base ;
- ne jamais écraser son mot de passe ou révoquer ses droits sans approbation spécifique.

## 12. Script de provisionnement proposé — non exécuté

Ce script est destiné à `psql`, après audit réel satisfaisant et approbation humaine. Il suppose une connexion autorisée à la base confirmée avec un opérateur capable de créer un rôle et d'accorder les privilèges sur la base, le schéma et les vues. Il ne contient aucun secret et refuse de modifier un rôle préexistant.

```sql
\set ON_ERROR_STOP on

SELECT current_database() = 'ecommerce_dw' AS expected_database \gset
\if :expected_database
\echo 'Target database confirmed.'
\else
\echo 'STOP: connected database is not the approved target.'
\quit 3
\endif

SELECT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
) AS api_role_exists \gset

\if :api_role_exists
\echo 'STOP: ecommerce_api_readonly already exists; audit it before changes.'
\quit 4
\endif

BEGIN;

SET LOCAL password_encryption = 'scram-sha-256';

CREATE ROLE ecommerce_api_readonly
    LOGIN
    NOINHERIT
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS;

\password ecommerce_api_readonly

ALTER ROLE ecommerce_api_readonly
    IN DATABASE ecommerce_dw
    SET default_transaction_read_only = 'on';

ALTER ROLE ecommerce_api_readonly
    IN DATABASE ecommerce_dw
    SET statement_timeout = '5s';

ALTER ROLE ecommerce_api_readonly
    IN DATABASE ecommerce_dw
    SET lock_timeout = '2s';

ALTER ROLE ecommerce_api_readonly
    IN DATABASE ecommerce_dw
    SET idle_in_transaction_session_timeout = '30s';

GRANT CONNECT
    ON DATABASE ecommerce_dw
    TO ecommerce_api_readonly;

GRANT USAGE
    ON SCHEMA analytics
    TO ecommerce_api_readonly;

GRANT SELECT ON
    analytics.vw_global_kpis,
    analytics.vw_monthly_sales,
    analytics.vw_category_sales,
    analytics.vw_seller_performance,
    analytics.vw_delivery_performance,
    analytics.vw_customer_satisfaction,
    analytics.vw_delivery_satisfaction
    TO ecommerce_api_readonly;

COMMIT;
```

### 12.1 Pourquoi `\password`

La commande interactive `\password` évite d'écrire un secret dans le fichier, l'historique de shell ou la documentation. L'opérateur doit confirmer que le serveur utilise SCRAM et que le canal d'administration est protégé. Aucun mot de passe factice n'est fourni.

### 12.2 Pourquoi le script n'inclut pas de révocation globale

Le script ne contient pas :

- `GRANT ALL` ;
- `GRANT SELECT ON ALL TABLES IN SCHEMA` ;
- privilège sur `dw` ou `staging` ;
- `ALTER DEFAULT PRIVILEGES` ;
- `REVOKE ... FROM PUBLIC` ;
- modification d'une vue, d'un schéma ou d'un autre rôle.

Les ACL globales doivent être traitées dans un changement séparé après analyse d'impact. Le rôle neuf n'a aucun privilège direct préalable et aucune appartenance ; les seules permissions directes ajoutées sont celles listées.

### 12.3 Idempotence

- Les `GRANT` et `ALTER ROLE ... SET` sont répétables, mais le chemin complet ne l'est volontairement pas.
- La création s'arrête si le rôle existe : elle ne transforme jamais silencieusement un rôle historique.
- Une relance après échec doit commencer par vérifier si la transaction a été annulée et si le rôle existe.
- Le script doit rester sous `ON_ERROR_STOP`; la transaction empêche un provisionnement partiel lors d'une erreur SQL transactionnelle.

## 13. Préconditions d'exécution

Toutes les conditions suivantes sont obligatoires :

1. `current_database()` confirme `ecommerce_dw` ou la cible approuvée est explicitement mise à jour dans le plan.
2. La version et le port serveur sont confirmés.
3. Les trois schémas et les sept vues existent dans le catalogue.
4. Les colonnes/définitions réelles correspondent aux scripts versionnés.
5. Les vues sont `relkind='v'`, sans `security_invoker=true`.
6. Le propriétaire de chaque vue est approuvé et possède les droits sous-jacents nécessaires.
7. Le rôle `ecommerce_api_readonly` n'existe pas, ou un plan distinct est approuvé pour le rôle existant.
8. Les ACL `PUBLIC`, privilèges directs, appartenances, propriétés et privilèges par défaut sont audités.
9. Aucun accès effectif à `dw`/`staging` ne résultera de `PUBLIC` ou d'une appartenance.
10. Aucun `CREATE` effectif non souhaité ne résultera de `PUBLIC` sur `public`/autres schémas.
11. La politique `TEMPORARY` de la base est explicitement acceptée ou corrigée dans un changement global approuvé.
12. `password_encryption`/`pg_hba.conf` sont compatibles SCRAM ; aucun secret n'est journalisé.
13. L'opérateur dispose des autorités nécessaires sans réutilisation automatique des identifiants ETL par FastAPI.
14. Power BI et les autres consommateurs ont été considérés avant toute éventuelle modification d'ACL globale.

## 14. Postconditions à vérifier

Après une future exécution approuvée :

- rôle `LOGIN`, `NOINHERIT`, non superuser, sans création DB/rôle, réplication ou bypass RLS ;
- aucune appartenance et aucun objet possédé ;
- paramètres de session en lecture seule et délais d'expiration présents pour `ecommerce_dw` ;
- `CONNECT` effectif sur la base ;
- `USAGE` effectif sur `analytics` ;
- `SELECT` effectif sur exactement les sept vues ;
- absence d'accès direct effectif à `dw` et `staging` ;
- absence de droits d'écriture/création effectifs ;
- connexion Psycopg 3 réussie sans exposition du DSN ;
- vitalité indépendante de PostgreSQL et disponibilité à 200 seulement lorsque `SELECT 1` réussit.

## 15. Plan de provisionnement — Étape B

1. Faire exécuter le lot d'audit réel par un opérateur autorisé dans une session `READ ONLY`.
2. Archiver uniquement une sortie expurgée : noms, ACL et propriétaires, jamais de secret.
3. Comparer définitions, colonnes et dépendances aux sept scripts.
4. Classer les privilèges en direct, hérités, `PUBLIC` et propriété.
5. Résoudre toute condition bloquante par une décision séparée.
6. Soumettre le script final et l'identité de l'opérateur à approbation.
7. Exécuter le script une seule fois avec `ON_ERROR_STOP`.
8. Vérifier immédiatement les postconditions par catalogues et fonctions `has_*_privilege`.
9. Ne configurer FastAPI qu'après validation du rôle.

## 16. Plan de validation des permissions

La validation doit privilégier les catalogues et fonctions de privilège, sans tentative d'écriture réelle.

### 16.1 Attributs et appartenances

Réutiliser les requêtes `pg_roles` et `pg_auth_members` de la section 9. Vérifier également les objets possédés :

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';

SELECT n.nspname, c.relname, c.relkind
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
JOIN pg_roles AS r ON r.oid = c.relowner
WHERE r.rolname = 'ecommerce_api_readonly'
ORDER BY n.nspname, c.relname;

COMMIT;
```

Résultat attendu : zéro ligne.

### 16.2 Privilèges effectifs attendus

Après provisionnement seulement, exécuter avec un auditeur autorisé :

```sql
BEGIN READ ONLY;
SET LOCAL statement_timeout = '5s';

SELECT
    has_database_privilege(
        'ecommerce_api_readonly', current_database(), 'CONNECT'
    ) AS can_connect,
    has_database_privilege(
        'ecommerce_api_readonly', current_database(), 'TEMPORARY'
    ) AS can_create_temp;

SELECT
    nspname,
    has_schema_privilege('ecommerce_api_readonly', oid, 'USAGE') AS can_use,
    has_schema_privilege('ecommerce_api_readonly', oid, 'CREATE') AS can_create
FROM pg_namespace
WHERE nspname IN ('public', 'staging', 'dw', 'analytics')
ORDER BY nspname;

SELECT
    n.nspname,
    c.relname,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'SELECT') AS can_select,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'INSERT') AS can_insert,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'UPDATE') AS can_update,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'DELETE') AS can_delete,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'TRUNCATE') AS can_truncate
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname IN ('staging', 'dw', 'analytics')
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
ORDER BY n.nspname, c.relname;

COMMIT;
```

Attendus :

- `can_connect=true` ;
- `analytics.can_use=true`, `analytics.can_create=false` ;
- `dw`/`staging`: `can_use=false`, `can_create=false` ;
- `can_select=true` seulement sur les sept vues `analytics` ;
- tous les droits d'écriture `false` ;
- `can_create_temp=false` si l'exigence « aucun objet » inclut les temporaires ; sinon l'exception doit être explicitement acceptée et documentée.

## 17. Plan de configuration locale — Étape C

Après validation du rôle :

1. fournir le secret par le mécanisme local approuvé, jamais dans Git ou le chat ;
2. construire `DATABASE_URL` avec `postgresql+psycopg` et `ecommerce_api_readonly` ;
3. conserver l'hôte/port/base confirmés ;
4. ne pas réutiliser `DB_USER=ecommerce_user` pour FastAPI ;
5. vérifier que les journaux ne contiennent ni DSN ni mot de passe ;
6. conserver pool et délais d'expiration bornés ;
7. ne modifier ni `.env.example` ni le code pendant cette étape de provisionnement sans mission dédiée.

## 18. Plan de tests FastAPI/PostgreSQL — Étapes D et E

### 18.1 Intégration de fondation

Après autorisation explicite :

- activer volontairement `RUN_POSTGRES_INTEGRATION_TESTS=true` ;
- injecter `DATABASE_URL` dans le processus, sans l'afficher ;
- exécuter uniquement [`tests/api/test_integration_postgres.py`](../tests/api/test_integration_postgres.py) ;
- confirmer `SELECT 1`, fermeture du pool, disponibilité HTTP 200 et vitalité HTTP 200 ;
- retirer les variables de processus après le test.

### 18.2 Accès aux vues

Dans une mission séparée, vérifier les sept vues avec des requêtes bornées et approuvées. Ne pas exécuter les requêtes de validation embarquées dans les scripts de création et ne pas lancer les pipelines.

L'accès refusé à `dw`/`staging` et l'absence d'écriture doivent être prouvés par catalogues/fonctions de privilège. Une tentative d'écriture réelle est inutile et potentiellement dangereuse.

## 19. Risques et mesures préventives

| # | Risque | Gravité | Probabilité actuelle | Déclencheur | Prévention | Vérification |
|---:|---|---|---|---|---|---|
| 1 | rôle API déjà existant | élevée | inconnue | rôle trouvé dans `pg_roles` | arrêt du script conditionnel | audit attributs/ACL/appartenances |
| 2 | privilèges hérités larges | critique | inconnue | appartenance ou propriété | aucune appartenance, `NOINHERIT`, aucune propriété | `pg_auth_members`, propriétaires des catalogues |
| 3 | droits via `PUBLIC` | critique | inconnue | ACL publique sur DB/schémas/objets | audit avant création, changement global séparé | `aclexplode`, `has_*_privilege` |
| 4 | propriétaire de vue inadapté | élevée | inconnue | administrateur propriétaire inattendu ou sans droits sous-jacents | propriétaire de service approuvé, non API | `pg_views`, `pg_class`, dépendances |
| 5 | vue `security_invoker` | critique | faible statiquement, inconnue sur l'instance | `reloptions` l'active | bloquer, ne pas accorder `dw` | `pg_class.reloptions` |
| 6 | accès indirect aux tables DW | moyenne | inhérente aux droits des propriétaires des vues | colonnes/définitions trop larges | exposer seulement les sept vues auditées | comparer `pg_get_viewdef` aux scripts |
| 7 | mauvaise base cible | critique | faible documentairement | DSN ou session vise autre DB | précondition `current_database()` | audit instance avant script |
| 8 | réutilisation des identifiants ETL | critique | possible localement | fallback `DB_*` ou secret copié | `DATABASE_URL` dédié | inspecter username sans afficher DSN |
| 9 | secret dans journaux/historique | critique | faible si procédure suivie | mot de passe en CLI/script | `\password`, journaux masqués | revue de fichiers/journaux expurgés |
| 10 | permissions insuffisantes des vues | élevée | inconnue | propriétaire ou appelant sans droits | contrôle préalable du propriétaire et des dépendances | connexion API + SELECT bornés futurs |
| 11 | délai d'expiration de connexion/requête | moyenne | possible | réseau, verrou, vue coûteuse | délais d'expiration + pool borné | test d'intégration et mesures de latence |
| 12 | divergence local/déploiement | élevée | probable à terme | HBA, TLS, DNS, versions différents | configuration par environnement | audit chaque environnement |
| 13 | requêtes analytiques coûteuses | élevée | à mesurer | scans/jointures/fenêtres fréquents | filtres, limites, budgets, plans | `EXPLAIN` ultérieur autorisé |
| 14 | rupture Power BI/autres clients | critique | possible si ACL globales | révocation `PUBLIC` ou changement de propriétaire | aucun changement global dans ce script | inventaire des consommateurs et test séparé |
| 15 | création d'objets temporaires | moyenne | fréquente par défaut PostgreSQL | `PUBLIC TEMPORARY` sur la base | décision explicite avant provisionnement | ACL base + `has_database_privilege` |
| 16 | `CREATE` dans `public` | élevée | dépend version/upgrade | `PUBLIC CREATE` historique | audit ACL, changement global séparé | `has_schema_privilege` |
| 17 | dérive définition réelle/dépôt | élevée | inconnue | modifications manuelles en base | comparer définitions/colonnes | `pg_get_viewdef`, `information_schema` |
| 18 | fonction personnalisée dangereuse | critique | faible statiquement | vue réelle appelle une fonction non auditée | bloquer toute divergence | dépendances `pg_depend`/définition |

## 20. Retour arrière futur

Le retour arrière n'est pas exécuté dans cette étape.

Procédure prudente après un provisionnement approuvé :

1. en incident, désactiver d'abord la connexion avec `ALTER ROLE ecommerce_api_readonly NOLOGIN` ;
2. arrêter l'application et disposer le pool ;
3. vérifier sessions, appartenances, propriétés et dépendances ;
4. révoquer uniquement les trois familles de privilèges directs accordées par le script ;
5. supprimer le rôle uniquement s'il est neuf, inutilisé, sans objet possédé ni dépendance, avec approbation séparée ;
6. ne jamais révoquer `PUBLIC` ou modifier les vues pour un retour arrière ciblé.

Les commandes administratives de retour arrière doivent faire l'objet d'une validation explicite ; elles ne sont volontairement pas présentées comme à exécuter maintenant.

## 21. Décisions ouvertes

1. Quel compte/opérateur est autorisé à réaliser l'audit réel et le provisionnement ?
2. L'instance cible confirme-t-elle `ecommerce_dw`, `localhost:5432` et la version documentée ?
3. Le rôle API existe-t-il déjà ?
4. Qui possède réellement `analytics` et les sept vues ?
5. Les vues réelles utilisent-elles toutes les droits de leur propriétaire et sont-elles conformes au dépôt ?
6. `PUBLIC` possède-t-il `CONNECT`, `TEMPORARY`, `CREATE`, `USAGE`, `SELECT` ou `EXECUTE` incompatibles ?
7. L'interdiction de création inclut-elle explicitement les tables temporaires ? Le présent audit recommande oui.
8. Une politique globale d'ACL est-elle nécessaire, et quels consommateurs seraient impactés ?
9. L'authentification HBA utilise-t-elle SCRAM et un transport approprié pour l'environnement futur ?
10. Quel budget de latence sera retenu pour les vues en Phase 6.3 ?

## 22. État Git final attendu

La seule nouvelle entrée de cette étape doit être :

```text
?? docs/PHASE_6_2_1_POSTGRES_READONLY_AUDIT.md
```

Elle s'ajoute aux changements locaux préexistants sans les modifier. L'index doit rester vide. Aucun commit ou push n'est autorisé.

## 23. Recommandation

### GO WITH CONDITIONS

Le contrat minimal est techniquement cohérent : une vue correctement possédée et exécutée avec les droits de son propriétaire permet de donner `SELECT` sur la vue sans donner accès direct aux tables `dw`. Le script proposé est borné, explicite, transactionnel, sans secret et s'arrête sur un rôle préexistant.

Le provisionnement n'est toutefois **pas encore autorisé**. Il reste conditionné à un audit réel des métadonnées, car l'état réel des ACL `PUBLIC`, propriétaires, options de vues, appartenances, privilèges par défaut et droits de création ne peut pas être prouvé depuis le dépôt.

Après validation de ce rapport, l'Étape B pourra être menée dans une mission séparée avec un opérateur et une instance explicitement autorisés. La Phase 6.3 ne doit pas commencer pendant cette étape.
