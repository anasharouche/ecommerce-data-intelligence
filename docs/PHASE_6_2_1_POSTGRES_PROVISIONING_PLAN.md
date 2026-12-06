# Phase 6.2.1 — Plan de provisionnement PostgreSQL en lecture seule

> **Statut : préparation terminée, approbation d'exécution en attente.**
> Aucun `CREATE ROLE`, `ALTER ROLE`, `GRANT` ou `REVOKE` n'a été exécuté pendant cette étape.

## 1. Synthèse

L'audit administratif réel place le projet dans le **SCÉNARIO B** : `ecommerce_user` possède la base `ecommerce_dw`, les schémas métier et les sept vues analytiques, mais il n'est ni superutilisateur ni `CREATEROLE`. Il peut donc accorder les privilèges minimaux sur ses objets, mais il ne peut pas créer ni administrer le rôle `ecommerce_api_readonly`.

Le provisionnement nécessite deux responsabilités distinctes :

1. un compte PostgreSQL superutilisateur explicitement autorisé, normalement `postgres` dans l'installation locale, pour créer le rôle, poser ses paramètres, définir son secret et activer `LOGIN` ;
2. `ecommerce_user`, propriétaire des objets, pour accorder `CONNECT`, `USAGE` et les sept `SELECT` nominatifs.

Le plan utilise une activation progressive : le rôle est créé en `NOLOGIN` et sans mot de passe, les privilèges sont accordés, puis le secret est défini interactivement et `LOGIN` est activé en dernier. Un échec intermédiaire laisse donc un rôle non connectable. Aucun nettoyage destructif ou `DROP ROLE` automatique n'est prévu.

La conservation de `PUBLIC TEMPORARY` sur `ecommerce_dw` a été explicitement acceptée pour le développement local. Le plan ne modifie aucune ACL globale et n'affecte pas Power BI, l'ETL ou les autres utilisateurs.

**Décision : GO WITH CONDITIONS.** L'exécution reste interdite avant l'approbation explicite du SQL et l'autorisation nominative d'utiliser un compte administrateur approprié.

## 2. État initial

### 2.1 PostgreSQL

| Élément | État vérifié |
|---|---|
| Serveur | PostgreSQL 18.1 |
| Hôte / port | `localhost:5432` |
| Base | `ecommerce_dw` |
| Compte propriétaire | `ecommerce_user` |
| Rôle cible | absent lors du contrôle administratif |
| Vues | sept vues ordinaires utilisant les droits de leur propriétaire présentes |
| `security_invoker` | absent |
| RLS | absent |
| ACL métier publiques | aucune sur `analytics`, `dw`, `staging` et leurs relations |
| Privilèges par défaut personnalisés | aucun |
| `PUBLIC CONNECT` | conservé |
| `PUBLIC TEMPORARY` | conservé et accepté pour le local |
| `PUBLIC USAGE` sur `public` | conservé |
| `PUBLIC CREATE` sur `public` | absent |

Sources : [`PHASE_6_2_1_POSTGRES_READONLY_AUDIT.md`](PHASE_6_2_1_POSTGRES_READONLY_AUDIT.md) et [`PHASE_6_2_1_POSTGRES_LIVE_AUDIT.md`](PHASE_6_2_1_POSTGRES_LIVE_AUDIT.md).

### 2.2 Git

État contrôlé avant préparation :

```text
Branch: main
HEAD: fc4ebdd9a72ab196987de4fa693b4f262773a7b6
Index: empty

 M .env.example
 M powerbi/ecommerce_data_intelligence.Report/definition/pages/pages.json
?? docs/PHASE_6_1_BACKEND_ARCHITECTURE.md
?? docs/PHASE_6_2_1_POSTGRES_LIVE_AUDIT.md
?? docs/PHASE_6_2_1_POSTGRES_READONLY_AUDIT.md
?? docs/PHASE_6_2_BACKEND_FOUNDATION.md
?? requirements-api.txt
?? src/api/
?? tests/api/
```

Ces changements sont préexistants et protégés. Le présent plan est la seule nouvelle entrée autorisée.

## 3. Résultat de l'audit administratif

L'audit a été lancé par l'utilisateur avec `psql`, mot de passe saisi interactivement. Il a retourné un code de sortie déclaré de **0**. La sortie comporte `BEGIN`, deux `SET` locaux, toutes les requêtes attendues et `ROLLBACK`, sans `ERROR` ni `FATAL`.

Empreinte SHA-256 de la sortie temporaire :

```text
6E8FEBD554AB6A3016DB7EFFEE1DAC8AB788218B6939603587065D8788854117
```

### 3.1 Attributs de `ecommerce_user`

| Attribut | Valeur réelle |
|---|---:|
| `LOGIN` | oui |
| `SUPERUSER` | non |
| `CREATEROLE` | non |
| `CREATEDB` | non |
| `INHERIT` | oui |
| `REPLICATION` | non |
| `BYPASSRLS` | non |
| Appartenances | aucune |

### 3.2 Propriété et capacité d'accorder des privilèges

`ecommerce_user` :

- possède `ecommerce_dw` ;
- possède `analytics`, `dw` et `staging` ;
- possède les sept vues analytiques ;
- possède `CONNECT`, `CREATE` et `TEMPORARY` sur la base ;
- possède `USAGE`/`CREATE` sur les schémas métier ;
- possède `SELECT` sur les sept vues.

Il peut donc accorder les privilèges d'objet minimaux. La propriété ne lui donne toutefois pas `CREATEROLE`.

### 3.3 Rôle cible

`ecommerce_api_readonly` était toujours absent au moment du contrôle. Cette précondition sera revérifiée immédiatement avant la future création.

## 4. Scénario retenu

### SCÉNARIO B — compte administrateur explicitement autorisé nécessaire

`ecommerce_user` ne peut pas exécuter `CREATE ROLE` ni les `ALTER ROLE` portant sur un autre rôle.

Compte requis pour les opérations de rôle :

- un rôle PostgreSQL superutilisateur explicitement autorisé ;
- dans l'installation locale standard, le compte attendu est `postgres`, mais ce compte n'est **pas encore autorisé** par le présent prompt ;
- aucun secret administrateur ne doit être communiqué à Codex, stocké dans un fichier ou injecté automatiquement.

Un simple compte `CREATEROLE` n'est pas retenu : les versions PostgreSQL récentes peuvent donner au créateur une option administrative sur le nouveau rôle. Utiliser un superutilisateur explicitement autorisé évite cette appartenance automatique et permet de conserver le contrat « aucune appartenance » sans ajouter de `REVOKE` correctif.

Compte requis pour accorder les privilèges d'objet :

- `ecommerce_user`, en tant que propriétaire de la base, du schéma `analytics` et des sept vues.

Cette séparation réduit l'usage du compte administrateur aux seules opérations impossibles pour le propriétaire applicatif.

## 5. Contrat final du rôle

État final attendu :

| Propriété | Valeur |
|---|---|
| Nom | `ecommerce_api_readonly` |
| Connexion | `LOGIN` |
| Héritage | `NOINHERIT` |
| Superutilisateur | `NOSUPERUSER` |
| Création de bases | `NOCREATEDB` |
| Création de rôles | `NOCREATEROLE` |
| Réplication | `NOREPLICATION` |
| Bypass RLS | `NOBYPASSRLS` |
| Appartenances | aucune |
| Objets possédés | aucun |

Privilèges directs autorisés :

- `CONNECT` sur `ecommerce_dw` ;
- `USAGE` sur `analytics` ;
- `SELECT` sur exactement sept vues approuvées.

Privilèges reçus via `PUBLIC` et acceptés pour le local :

- `CONNECT` sur `ecommerce_dw` ;
- `TEMPORARY` sur `ecommerce_dw` ;
- `USAGE` sur `public`.

Le `GRANT CONNECT` direct reste volontaire : il documente le contrat du rôle et survivra à une éventuelle évolution future de l'ACL `PUBLIC`.

## 6. Stratégie transactionnelle et d'authentification

### 6.1 Pourquoi créer d'abord en `NOLOGIN`

Le rôle est initialement créé avec :

- `NOLOGIN` ;
- `PASSWORD NULL` ;
- aucune appartenance ;
- aucun privilège d'objet.

Il ne peut donc pas ouvrir de session pendant que le provisionnement est incomplet.

### 6.2 Pourquoi ne pas placer `\password` dans la transaction de création

`\password` est une méta-commande `psql` qui demande le secret puis émet une commande de modification du mot de passe. Le plan ne suppose pas qu'elle participe à la transaction précédente.

Le flux de travail est volontairement séparé :

1. transaction administrateur : création `NOLOGIN` et paramètres ;
2. transaction propriétaire : privilèges minimaux ;
3. opération interactive administrateur : définition du mot de passe ;
4. commande administrateur distincte : activation `LOGIN` seulement après confirmation du succès du mot de passe.

Si la saisie du mot de passe échoue ou est annulée, l'opérateur ne doit pas exécuter l'activation `LOGIN`.

### 6.3 Secret

- saisie deux fois via `\password ecommerce_api_readonly` ;
- aucune valeur dans SQL, PowerShell, Git, journaux, rapports ou messages Codex ;
- `password_encryption` positionné à `scram-sha-256` dans la session administrateur ;
- validation préalable de la compatibilité `pg_hba.conf` par l'opérateur autorisé ;
- aucun `PGPASSWORD` en clair.

## 7. SQL exact proposé — Étape 1 administrateur

Exécuteur requis : compte superutilisateur explicitement autorisé, attendu `postgres` dans l'environnement local.

Ce script crée un rôle non connectable et pose ses paramètres. Il s'arrête si la base, l'autorité de l'opérateur ou l'absence du rôle ne sont pas conformes.

```sql
\set ON_ERROR_STOP on

SELECT current_database() = 'ecommerce_dw' AS expected_database \gset
\if :expected_database
\echo 'Target database confirmed.'
\else
\echo 'STOP: connected database is not ecommerce_dw.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT rolsuper AS authorized_superuser
FROM pg_roles
WHERE rolname = current_user
\gset

\if :authorized_superuser
\echo 'Authorized superuser capability confirmed.'
\else
\echo 'STOP: current user is not a superuser.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
) AS api_role_exists \gset

\if :api_role_exists
\echo 'STOP: ecommerce_api_readonly already exists; audit before any change.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

BEGIN;

CREATE ROLE ecommerce_api_readonly
    NOLOGIN
    NOINHERIT
    NOSUPERUSER
    NOCREATEDB
    NOCREATEROLE
    NOREPLICATION
    NOBYPASSRLS
    PASSWORD NULL;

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

COMMIT;
```

### Effet exact

- crée un seul rôle, encore inutilisable pour se connecter ;
- interdit explicitement les attributs administratifs et l'héritage ;
- ne touche à aucun rôle existant ;
- ne modifie aucune ACL ;
- ne définit aucun secret ;
- applique uniquement des paramètres rôle/base, sans configuration globale.

## 8. SQL exact proposé — Étape 2 propriétaire des objets

Exécuteur requis : `ecommerce_user`.

Le script refuse d'accorder des privilèges si le rôle manque, est déjà connectable, possède un attribut administratif ou participe à une appartenance.

```sql
\set ON_ERROR_STOP on

SELECT current_database() = 'ecommerce_dw' AS expected_database \gset
\if :expected_database
\echo 'Target database confirmed.'
\else
\echo 'STOP: connected database is not ecommerce_dw.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT current_user = 'ecommerce_user' AS expected_executor \gset
\if :expected_executor
\echo 'Object owner confirmed.'
\else
\echo 'STOP: grants must be executed by ecommerce_user.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
) AS api_role_exists \gset

\if :api_role_exists
\echo 'Target role exists.'
\else
\echo 'STOP: target role does not exist.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT (
    NOT rolcanlogin
    AND NOT rolsuper
    AND NOT rolcreatedb
    AND NOT rolcreaterole
    AND NOT rolreplication
    AND NOT rolbypassrls
    AND NOT rolinherit
) AS safe_staged_role
FROM pg_roles
WHERE rolname = 'ecommerce_api_readonly'
\gset

\if :safe_staged_role
\echo 'Staged NOLOGIN role attributes confirmed.'
\else
\echo 'STOP: target role attributes are not the approved staged state.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SELECT NOT EXISTS (
    SELECT 1
    FROM pg_auth_members AS m
    JOIN pg_roles AS member ON member.oid = m.member
    JOIN pg_roles AS parent ON parent.oid = m.roleid
    WHERE member.rolname = 'ecommerce_api_readonly'
       OR parent.rolname = 'ecommerce_api_readonly'
) AS no_memberships \gset

\if :no_memberships
\echo 'No memberships confirmed.'
\else
\echo 'STOP: unexpected role membership detected.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

BEGIN;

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

### Effet exact

- ajoute un `CONNECT` direct sur la base ;
- ajoute `USAGE` sur le seul schéma `analytics` ;
- ajoute sept `SELECT` nominatifs ;
- aucun droit sur `dw`, `staging`, séquence ou fonction ;
- aucun droit d'écriture, création, administration ou appartenance ;
- aucun changement à `PUBLIC`.

## 8A. Barrière de sécurité préactivation — strictement en lecture seule

Exécuteur prévu : superutilisateur `postgres` explicitement autorisé, après les Étapes 1 et 2 et avant toute définition de mot de passe.

Le script ci-dessous ne modifie rien. Il contrôle les privilèges **effectifs**, y compris ceux reçus via `PUBLIC`, et retourne :

- code `0` avec verdict `PASS` si toutes les assertions sont vraies ;
- code `3` de `psql` avec verdict `FAIL` si une assertion est fausse ;
- un code non nul `psql` si une requête échoue grâce à `ON_ERROR_STOP`.

Le chemin temporaire prévu lors d'une future exécution est :

```text
$env:TEMP\phase_6_2_1_03_prelogin_validate.sql
```

```sql
\set ON_ERROR_STOP on
\pset pager off
\pset null '<NULL>'

\if :{?require_password}
\else
\set require_password 0
\endif

BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '5000ms';
SET LOCAL lock_timeout = '2000ms';

-- Identité et attributs observables.
SELECT
    current_database() AS database_name,
    current_user AS audit_user,
    r.rolname,
    r.rolcanlogin,
    r.rolsuper,
    r.rolcreatedb,
    r.rolcreaterole,
    r.rolreplication,
    r.rolbypassrls,
    r.rolinherit
FROM pg_roles AS r
WHERE r.rolname = 'ecommerce_api_readonly';

-- Memberships entrants et sortants : zéro ligne attendu.
SELECT
    member.rolname AS member_name,
    parent.rolname AS granted_role,
    m.admin_option
FROM pg_auth_members AS m
JOIN pg_roles AS member ON member.oid = m.member
JOIN pg_roles AS parent ON parent.oid = m.roleid
WHERE member.rolname = 'ecommerce_api_readonly'
   OR parent.rolname = 'ecommerce_api_readonly'
ORDER BY member.rolname, parent.rolname;

-- Privilèges base et schémas, PUBLIC inclus par les fonctions has_*.
SELECT
    has_database_privilege(
        'ecommerce_api_readonly', 'ecommerce_dw', 'CONNECT'
    ) AS can_connect,
    has_database_privilege(
        'ecommerce_api_readonly', 'ecommerce_dw', 'TEMPORARY'
    ) AS can_create_temp,
    has_database_privilege(
        'ecommerce_api_readonly', 'ecommerce_dw', 'CREATE'
    ) AS can_create_in_database;

SELECT
    n.nspname,
    has_schema_privilege(
        'ecommerce_api_readonly', n.oid, 'USAGE'
    ) AS can_use,
    has_schema_privilege(
        'ecommerce_api_readonly', n.oid, 'CREATE'
    ) AS can_create
FROM pg_namespace AS n
WHERE n.nspname IN ('analytics', 'dw', 'staging', 'public')
ORDER BY n.nspname;

-- ACL directes du rôle cible : aucune expansion via acldefault/PUBLIC.
WITH target AS (
    SELECT oid
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
),
direct_acl AS (
    SELECT
        'database'::text AS object_type,
        d.datname::text AS object_name,
        acl.privilege_type,
        acl.is_grantable
    FROM target t
    CROSS JOIN pg_database d
    CROSS JOIN LATERAL aclexplode(d.datacl) acl
    WHERE acl.grantee = t.oid

    UNION ALL

    SELECT
        'schema',
        n.nspname,
        acl.privilege_type,
        acl.is_grantable
    FROM target t
    CROSS JOIN pg_namespace n
    CROSS JOIN LATERAL aclexplode(n.nspacl) acl
    WHERE acl.grantee = t.oid

    UNION ALL

    SELECT
        'relation',
        n.nspname || '.' || c.relname,
        acl.privilege_type,
        acl.is_grantable
    FROM target t
    CROSS JOIN pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(c.relacl) acl
    WHERE acl.grantee = t.oid

    UNION ALL

    SELECT
        'function',
        n.nspname || '.' || p.oid::regprocedure::text,
        acl.privilege_type,
        acl.is_grantable
    FROM target t
    CROSS JOIN pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    CROSS JOIN LATERAL aclexplode(p.proacl) acl
    WHERE acl.grantee = t.oid

    UNION ALL

    SELECT
        'column',
        n.nspname || '.' || c.relname || '.' || a.attname,
        acl.privilege_type,
        acl.is_grantable
    FROM target t
    CROSS JOIN pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(a.attacl) acl
    WHERE acl.grantee = t.oid
)
SELECT object_type, object_name, privilege_type, is_grantable
FROM direct_acl
ORDER BY object_type, object_name, privilege_type;

-- Fonctions applicatives effectivement exécutables. Zéro ligne attendu.
-- pg_catalog/information_schema sont volontairement exclus : leurs fonctions
-- intégrées et droits PUBLIC sont nécessaires au fonctionnement normal.
SELECT
    n.nspname AS function_schema,
    p.oid::regprocedure AS function_name,
    has_function_privilege(
        'ecommerce_api_readonly', p.oid, 'EXECUTE'
    ) AS can_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname IN ('analytics', 'dw', 'staging', 'public')
  AND has_function_privilege(
      'ecommerce_api_readonly', p.oid, 'EXECUTE'
  )
ORDER BY n.nspname, p.oid::regprocedure::text;

-- Toutes les permissions relationnelles effectives dans les schémas utilisateur.
SELECT
    n.nspname,
    c.relname,
    c.relkind,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'SELECT') AS can_select,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'INSERT') AS can_insert,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'UPDATE') AS can_update,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'DELETE') AS can_delete,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'TRUNCATE') AS can_truncate,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'REFERENCES') AS can_reference,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'TRIGGER') AS can_trigger,
    has_table_privilege('ecommerce_api_readonly', c.oid, 'MAINTAIN') AS can_maintain
FROM pg_class AS c
JOIN pg_namespace AS n ON n.oid = c.relnamespace
WHERE n.nspname !~ '^pg_'
  AND n.nspname <> 'information_schema'
  AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
  AND (
      has_table_privilege('ecommerce_api_readonly', c.oid, 'SELECT')
      OR has_table_privilege('ecommerce_api_readonly', c.oid, 'INSERT')
      OR has_table_privilege('ecommerce_api_readonly', c.oid, 'UPDATE')
      OR has_table_privilege('ecommerce_api_readonly', c.oid, 'DELETE')
      OR has_table_privilege('ecommerce_api_readonly', c.oid, 'TRUNCATE')
      OR has_table_privilege('ecommerce_api_readonly', c.oid, 'REFERENCES')
      OR has_table_privilege('ecommerce_api_readonly', c.oid, 'TRIGGER')
      OR has_table_privilege('ecommerce_api_readonly', c.oid, 'MAINTAIN')
  )
ORDER BY n.nspname, c.relname;

-- Paramètres réellement enregistrés pour ce rôle et cette base.
SELECT
    d.datname,
    split_part(setting_value, '=', 1) AS setting_name,
    split_part(setting_value, '=', 2) AS setting_value
FROM pg_db_role_setting AS s
JOIN pg_roles AS r ON r.oid = s.setrole
JOIN pg_database AS d ON d.oid = s.setdatabase
CROSS JOIN LATERAL unnest(s.setconfig) AS setting_value
WHERE r.rolname = 'ecommerce_api_readonly'
ORDER BY d.datname, setting_value;

-- État du secret sous forme booléenne uniquement ; aucun hash n'est lu dans
-- la sortie. 0 exige l'absence du secret, 1 exige un secret SCRAM.
SELECT
    CASE
        WHEN :'require_password'::integer = 0 THEN EXISTS (
            SELECT 1
            FROM pg_authid
            WHERE rolname = 'ecommerce_api_readonly'
              AND rolpassword IS NULL
        )
        WHEN :'require_password'::integer = 1 THEN EXISTS (
            SELECT 1
            FROM pg_authid
            WHERE rolname = 'ecommerce_api_readonly'
              AND rolpassword IS NOT NULL
              AND rolpassword LIKE 'SCRAM-SHA-256$%'
        )
        ELSE false
    END AS password_requirement_satisfied;

-- Comptage d'ownership : toutes les valeurs doivent être zéro.
WITH target AS (
    SELECT oid
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
)
SELECT
    (SELECT COUNT(*) FROM pg_database d, target t WHERE d.datdba = t.oid)
        AS owned_databases,
    (SELECT COUNT(*) FROM pg_namespace n, target t WHERE n.nspowner = t.oid)
        AS owned_schemas,
    (SELECT COUNT(*) FROM pg_class c, target t WHERE c.relowner = t.oid)
        AS owned_relations,
    (SELECT COUNT(*) FROM pg_proc p, target t WHERE p.proowner = t.oid)
        AS owned_functions,
    (SELECT COUNT(*) FROM pg_type ty, target t WHERE ty.typowner = t.oid)
        AS owned_types;

-- Verdict atomique. Une seule ligne et une variable psql toujours définie.
WITH
target AS (
    SELECT oid
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
),
allowed_views(view_name) AS (
    VALUES
        ('vw_global_kpis'),
        ('vw_monthly_sales'),
        ('vw_category_sales'),
        ('vw_seller_performance'),
        ('vw_delivery_performance'),
        ('vw_customer_satisfaction'),
        ('vw_delivery_satisfaction')
),
role_ok AS (
    SELECT EXISTS (
        SELECT 1
        FROM pg_roles
        WHERE rolname = 'ecommerce_api_readonly'
          AND NOT rolcanlogin
          AND NOT rolsuper
          AND NOT rolcreatedb
          AND NOT rolcreaterole
          AND NOT rolreplication
          AND NOT rolbypassrls
          AND NOT rolinherit
    ) AS ok
),
memberships_ok AS (
    SELECT NOT EXISTS (
        SELECT 1
        FROM pg_auth_members AS m
        JOIN target AS t ON m.member = t.oid OR m.roleid = t.oid
    ) AS ok
),
database_ok AS (
    SELECT EXISTS (
        SELECT 1
        FROM target AS t
        JOIN pg_database AS d ON d.datname = 'ecommerce_dw'
        WHERE has_database_privilege(t.oid, d.oid, 'CONNECT')
          AND has_database_privilege(t.oid, d.oid, 'TEMPORARY')
          AND NOT has_database_privilege(t.oid, d.oid, 'CREATE')
    ) AS ok
),
schemas_ok AS (
    SELECT
        EXISTS (
            SELECT 1 FROM target t, pg_namespace n
            WHERE n.nspname = 'analytics'
              AND has_schema_privilege(t.oid, n.oid, 'USAGE')
              AND NOT has_schema_privilege(t.oid, n.oid, 'CREATE')
        )
        AND EXISTS (
            SELECT 1 FROM target t, pg_namespace n
            WHERE n.nspname = 'public'
              AND has_schema_privilege(t.oid, n.oid, 'USAGE')
              AND NOT has_schema_privilege(t.oid, n.oid, 'CREATE')
        )
        AND EXISTS (
            SELECT 1 FROM target t, pg_namespace n
            WHERE n.nspname = 'dw'
              AND NOT has_schema_privilege(t.oid, n.oid, 'USAGE')
              AND NOT has_schema_privilege(t.oid, n.oid, 'CREATE')
        )
        AND EXISTS (
            SELECT 1 FROM target t, pg_namespace n
            WHERE n.nspname = 'staging'
              AND NOT has_schema_privilege(t.oid, n.oid, 'USAGE')
              AND NOT has_schema_privilege(t.oid, n.oid, 'CREATE')
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t, pg_namespace n
            WHERE n.nspname !~ '^pg_'
              AND n.nspname <> 'information_schema'
              AND n.nspname NOT IN ('analytics', 'public', 'dw', 'staging')
              AND (
                  has_schema_privilege(t.oid, n.oid, 'USAGE')
                  OR has_schema_privilege(t.oid, n.oid, 'CREATE')
              )
        ) AS ok
),
views_ok AS (
    SELECT
        (
            SELECT COUNT(*) = 7
            FROM target t
            CROSS JOIN allowed_views a
            JOIN pg_namespace n ON n.nspname = 'analytics'
            JOIN pg_class c
              ON c.relnamespace = n.oid
             AND c.relname = a.view_name
             AND c.relkind = 'v'
            WHERE has_table_privilege(t.oid, c.oid, 'SELECT')
              AND NOT has_table_privilege(t.oid, c.oid, 'INSERT')
              AND NOT has_table_privilege(t.oid, c.oid, 'UPDATE')
              AND NOT has_table_privilege(t.oid, c.oid, 'DELETE')
              AND NOT has_table_privilege(t.oid, c.oid, 'TRUNCATE')
              AND NOT has_table_privilege(t.oid, c.oid, 'REFERENCES')
              AND NOT has_table_privilege(t.oid, c.oid, 'TRIGGER')
              AND NOT has_table_privilege(t.oid, c.oid, 'MAINTAIN')
              AND NOT has_any_column_privilege(t.oid, c.oid, 'INSERT')
              AND NOT has_any_column_privilege(t.oid, c.oid, 'UPDATE')
              AND NOT has_any_column_privilege(t.oid, c.oid, 'REFERENCES')
        ) AS ok
),
other_relations_ok AS (
    SELECT NOT EXISTS (
        SELECT 1
        FROM target t
        CROSS JOIN pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname !~ '^pg_'
          AND n.nspname <> 'information_schema'
          AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
          AND NOT (
              n.nspname = 'analytics'
              AND c.relname IN (SELECT view_name FROM allowed_views)
              AND c.relkind = 'v'
          )
          AND (
              has_table_privilege(t.oid, c.oid, 'SELECT')
              OR has_table_privilege(t.oid, c.oid, 'INSERT')
              OR has_table_privilege(t.oid, c.oid, 'UPDATE')
              OR has_table_privilege(t.oid, c.oid, 'DELETE')
              OR has_table_privilege(t.oid, c.oid, 'TRUNCATE')
              OR has_table_privilege(t.oid, c.oid, 'REFERENCES')
              OR has_table_privilege(t.oid, c.oid, 'TRIGGER')
              OR has_table_privilege(t.oid, c.oid, 'MAINTAIN')
              OR has_any_column_privilege(t.oid, c.oid, 'SELECT')
              OR has_any_column_privilege(t.oid, c.oid, 'INSERT')
              OR has_any_column_privilege(t.oid, c.oid, 'UPDATE')
              OR has_any_column_privilege(t.oid, c.oid, 'REFERENCES')
          )
    )
    AND NOT EXISTS (
        SELECT 1
        FROM target t
        CROSS JOIN pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname !~ '^pg_'
          AND n.nspname <> 'information_schema'
          AND c.relkind = 'S'
          AND (
              has_sequence_privilege(t.oid, c.oid, 'USAGE')
              OR has_sequence_privilege(t.oid, c.oid, 'SELECT')
              OR has_sequence_privilege(t.oid, c.oid, 'UPDATE')
          )
    ) AS ok
),
ownership_ok AS (
    SELECT
        NOT EXISTS (SELECT 1 FROM pg_database d, target t WHERE d.datdba = t.oid)
        AND NOT EXISTS (SELECT 1 FROM pg_namespace n, target t WHERE n.nspowner = t.oid)
        AND NOT EXISTS (SELECT 1 FROM pg_class c, target t WHERE c.relowner = t.oid)
        AND NOT EXISTS (SELECT 1 FROM pg_proc p, target t WHERE p.proowner = t.oid)
        AND NOT EXISTS (SELECT 1 FROM pg_type ty, target t WHERE ty.typowner = t.oid)
        AS ok
),
direct_database_acl_ok AS (
    SELECT
        COUNT(*) = 1
        AND BOOL_AND(
            d.datname = 'ecommerce_dw'
            AND acl.privilege_type = 'CONNECT'
            AND NOT acl.is_grantable
        ) AS ok
    FROM target t
    CROSS JOIN pg_database d
    CROSS JOIN LATERAL aclexplode(d.datacl) acl
    WHERE acl.grantee = t.oid
),
direct_schema_acl_ok AS (
    SELECT
        COUNT(*) = 1
        AND BOOL_AND(
            n.nspname = 'analytics'
            AND acl.privilege_type = 'USAGE'
            AND NOT acl.is_grantable
        ) AS ok
    FROM target t
    CROSS JOIN pg_namespace n
    CROSS JOIN LATERAL aclexplode(n.nspacl) acl
    WHERE acl.grantee = t.oid
),
direct_relation_acl_ok AS (
    SELECT
        COUNT(*) = 7
        AND COUNT(DISTINCT c.oid) = 7
        AND BOOL_AND(
            n.nspname = 'analytics'
            AND c.relkind = 'v'
            AND c.relname IN (SELECT view_name FROM allowed_views)
            AND acl.privilege_type = 'SELECT'
            AND NOT acl.is_grantable
        ) AS ok
    FROM target t
    CROSS JOIN pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(c.relacl) acl
    WHERE acl.grantee = t.oid
),
direct_other_acl_ok AS (
    SELECT
        NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_proc p
            CROSS JOIN LATERAL aclexplode(p.proacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_type ty
            CROSS JOIN LATERAL aclexplode(ty.typacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_attribute a
            CROSS JOIN LATERAL aclexplode(a.attacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_default_acl d
            CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_language l
            CROSS JOIN LATERAL aclexplode(l.lanacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_largeobject_metadata lo
            CROSS JOIN LATERAL aclexplode(lo.lomacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_foreign_data_wrapper f
            CROSS JOIN LATERAL aclexplode(f.fdwacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_foreign_server s
            CROSS JOIN LATERAL aclexplode(s.srvacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_tablespace ts
            CROSS JOIN LATERAL aclexplode(ts.spcacl) acl
            WHERE acl.grantee = t.oid
        )
        AND NOT EXISTS (
            SELECT 1
            FROM target t
            CROSS JOIN pg_parameter_acl pa
            CROSS JOIN LATERAL aclexplode(pa.paracl) acl
            WHERE acl.grantee = t.oid
        ) AS ok
),
application_functions_ok AS (
    SELECT NOT EXISTS (
        SELECT 1
        FROM target t
        CROSS JOIN pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('analytics', 'dw', 'staging', 'public')
          AND has_function_privilege(t.oid, p.oid, 'EXECUTE')
    ) AS ok
),
settings_raw AS (
    SELECT
        s.setdatabase,
        split_part(setting_value, '=', 1) AS setting_name,
        lower(regexp_replace(
            split_part(setting_value, '=', 2), '\s+', '', 'g'
        )) AS setting_value
    FROM pg_db_role_setting s
    JOIN target t ON t.oid = s.setrole
    CROSS JOIN LATERAL unnest(s.setconfig) AS setting_value
),
settings AS (
    SELECT
        setdatabase,
        setting_name,
        setting_value,
        CASE
            WHEN setting_name = 'default_transaction_read_only' THEN NULL
            WHEN setting_value ~ '^[0-9]+([.][0-9]+)?$'
                THEN setting_value::numeric
            WHEN setting_value ~ '^[0-9]+([.][0-9]+)?us$'
                THEN regexp_replace(setting_value, 'us$', '')::numeric / 1000
            WHEN setting_value ~ '^[0-9]+([.][0-9]+)?ms$'
                THEN regexp_replace(setting_value, 'ms$', '')::numeric
            WHEN setting_value ~ '^[0-9]+([.][0-9]+)?s$'
                THEN regexp_replace(setting_value, 's$', '')::numeric * 1000
            WHEN setting_value ~ '^[0-9]+([.][0-9]+)?min$'
                THEN regexp_replace(setting_value, 'min$', '')::numeric * 60000
            WHEN setting_value ~ '^[0-9]+([.][0-9]+)?h$'
                THEN regexp_replace(setting_value, 'h$', '')::numeric * 3600000
            WHEN setting_value ~ '^[0-9]+([.][0-9]+)?d$'
                THEN regexp_replace(setting_value, 'd$', '')::numeric * 86400000
            ELSE NULL
        END AS timeout_ms
    FROM settings_raw
),
settings_ok AS (
    SELECT
        COUNT(*) = 4
        AND COALESCE(BOOL_AND(
            setdatabase = (SELECT oid FROM pg_database WHERE datname = 'ecommerce_dw')
            AND setting_name IN (
                'default_transaction_read_only',
                'statement_timeout',
                'lock_timeout',
                'idle_in_transaction_session_timeout'
            )
        ), false)
        AND COALESCE(lower((
            MAX(setting_value) FILTER (
                WHERE setting_name = 'default_transaction_read_only'
            )
        )) IN ('on', 'true', 'yes', '1'), false)
        AND COALESCE(MAX(timeout_ms) FILTER (
            WHERE setting_name = 'statement_timeout'
        ), -1) = 5000
        AND COALESCE(MAX(timeout_ms) FILTER (
            WHERE setting_name = 'lock_timeout'
        ), -1) = 2000
        AND COALESCE(MAX(timeout_ms) FILTER (
            WHERE setting_name = 'idle_in_transaction_session_timeout'
        ), -1) = 30000 AS ok
    FROM settings
),
password_ok AS (
    SELECT
        CASE
            WHEN :'require_password'::integer = 0 THEN EXISTS (
                SELECT 1
                FROM pg_authid
                WHERE rolname = 'ecommerce_api_readonly'
                  AND rolpassword IS NULL
            )
            WHEN :'require_password'::integer = 1 THEN EXISTS (
                SELECT 1
                FROM pg_authid
                WHERE rolname = 'ecommerce_api_readonly'
                  AND rolpassword IS NOT NULL
                  AND rolpassword LIKE 'SCRAM-SHA-256$%'
            )
            ELSE false
        END AS ok
)
SELECT
    COALESCE(
    current_database() = 'ecommerce_dw'
    AND role_ok.ok
    AND memberships_ok.ok
    AND database_ok.ok
    AND schemas_ok.ok
    AND views_ok.ok
    AND other_relations_ok.ok
    AND ownership_ok.ok
    AND direct_database_acl_ok.ok
    AND direct_schema_acl_ok.ok
    AND direct_relation_acl_ok.ok
    AND direct_other_acl_ok.ok
    AND application_functions_ok.ok
    AND settings_ok.ok
    AND password_ok.ok,
    false) AS prelogin_pass
FROM role_ok, memberships_ok, database_ok, schemas_ok,
     views_ok, other_relations_ok, ownership_ok,
     direct_database_acl_ok, direct_schema_acl_ok,
     direct_relation_acl_ok, direct_other_acl_ok,
     application_functions_ok, settings_ok, password_ok
\gset

\if :prelogin_pass
SELECT 'PASS' AS prelogin_security_verdict;
ROLLBACK;
\else
SELECT 'FAIL' AS prelogin_security_verdict;
ROLLBACK;
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif
```

### Condition d'arrêt et reprise

- Toute sortie différente de `PASS` ou tout code non nul interdit `\password` et `LOGIN`.
- Aucun droit n'est corrigé automatiquement.
- L'état du rôle est réaudité et un nouveau plan est soumis si une assertion échoue.
- Après `PASS`, la procédure peut seulement passer à l'Étape 3 déjà approuvée.

## 9. Opérations exactes proposées — Étape 3 : secret et activation

Exécuteur requis : le même compte administrateur autorisé qu'à l'Étape 1.

Cette étape doit être effectuée interactivement, après confirmation du succès des Étapes 1 et 2. Elle ne doit pas être lancée comme une continuation automatique.

### 9.1 Vérification préalable

```sql
SELECT
    rolname,
    rolcanlogin,
    rolsuper,
    rolcreatedb,
    rolcreaterole,
    rolreplication,
    rolbypassrls,
    rolinherit
FROM pg_roles
WHERE rolname = 'ecommerce_api_readonly';
```

Attendu avant le secret : rôle présent, `rolcanlogin=false`, tous les attributs administratifs `false`, `rolinherit=false`.

### 9.2 Définition interactive du secret

La définition reste interactive avec `\password` ; le secret n'apparaît ni dans le script, ni dans l'historique, ni dans une variable d'environnement. Pour éviter toute poursuite après un échec, cette méta-commande est exécutée par le script de finalisation de niveau supérieur décrit en 9B :

```sql
SET password_encryption = 'scram-sha-256';
\password ecommerce_api_readonly
```

`ON_ERROR_STOP` est actif dans ce script de niveau supérieur. En cas d'erreur de `\password`, le processus `psql` se termine avec un code non nul et n'atteint ni la barrière ni l'activation.

### 9.3 Activation finale

La commande suivante ne doit pas être saisie isolément. Elle est placée après la seconde barrière dans le script de finalisation de niveau supérieur :

```sql
ALTER ROLE ecommerce_api_readonly LOGIN;
RESET password_encryption;
```

`ALTER ROLE ... LOGIN` est la dernière mutation du provisionnement. Le script de niveau supérieur ne l'atteint que si `\password` réussit et si la barrière complète avec `require_password=1` rend `PASS`. Si elle échoue, le rôle reste `NOLOGIN` et aucune nouvelle tentative automatique n'est effectuée.

## 9A. Validation postactivation — connexion réelle du compte API

Exécuteur prévu : `ecommerce_api_readonly`, avec saisie interactive de son mot de passe, uniquement après activation autorisée de `LOGIN`.

Le script :

- ne retourne aucune ligne métier ;
- utilise `LIMIT 0` sur les sept vues ;
- vérifie les droits par catalogues et fonctions `has_*_privilege` ;
- produit `PASS` ou `FAIL` ;
- exécute `ROLLBACK` avant l'erreur volontaire qui garantit un code non nul.

Chemin temporaire prévu :

```text
$env:TEMP\phase_6_2_1_04_postlogin_validate.sql
```

```sql
\set ON_ERROR_STOP on
\pset pager off
\pset null '<NULL>'

-- Valeurs de session héritées du rôle, observées avant la transaction explicite.
SELECT
    current_database() AS database_name,
    current_user AS connected_role,
    current_setting('default_transaction_read_only') AS default_read_only,
    current_setting('transaction_read_only') AS transaction_read_only,
    current_setting('statement_timeout') AS statement_timeout,
    current_setting('lock_timeout') AS lock_timeout,
    current_setting('idle_in_transaction_session_timeout') AS idle_timeout;

BEGIN TRANSACTION READ ONLY;

SHOW transaction_read_only;
SHOW statement_timeout;
SHOW lock_timeout;
SHOW idle_in_transaction_session_timeout;

SELECT 1 AS connection_check;

-- Contrôle de permission et de résolution sans extraire de donnée métier.
SELECT 1 FROM analytics.vw_global_kpis LIMIT 0;
SELECT 1 FROM analytics.vw_monthly_sales LIMIT 0;
SELECT 1 FROM analytics.vw_category_sales LIMIT 0;
SELECT 1 FROM analytics.vw_seller_performance LIMIT 0;
SELECT 1 FROM analytics.vw_delivery_performance LIMIT 0;
SELECT 1 FROM analytics.vw_customer_satisfaction LIMIT 0;
SELECT 1 FROM analytics.vw_delivery_satisfaction LIMIT 0;

SELECT
    n.nspname,
    has_schema_privilege(current_user, n.oid, 'USAGE') AS can_use,
    has_schema_privilege(current_user, n.oid, 'CREATE') AS can_create
FROM pg_namespace AS n
WHERE n.nspname IN ('analytics', 'dw', 'staging', 'public')
ORDER BY n.nspname;

WITH
allowed_views(view_name) AS (
    VALUES
        ('vw_global_kpis'),
        ('vw_monthly_sales'),
        ('vw_category_sales'),
        ('vw_seller_performance'),
        ('vw_delivery_performance'),
        ('vw_customer_satisfaction'),
        ('vw_delivery_satisfaction')
),
role_ok AS (
    SELECT EXISTS (
        SELECT 1
        FROM pg_roles
        WHERE rolname = 'ecommerce_api_readonly'
          AND rolcanlogin
          AND NOT rolsuper
          AND NOT rolcreatedb
          AND NOT rolcreaterole
          AND NOT rolreplication
          AND NOT rolbypassrls
          AND NOT rolinherit
    ) AS ok
),
memberships_ok AS (
    SELECT NOT EXISTS (
        SELECT 1
        FROM pg_auth_members m
        JOIN pg_roles r ON r.oid = m.member OR r.oid = m.roleid
        WHERE r.rolname = 'ecommerce_api_readonly'
    ) AS ok
),
database_ok AS (
    SELECT
        has_database_privilege(current_user, 'ecommerce_dw', 'CONNECT')
        AND has_database_privilege(current_user, 'ecommerce_dw', 'TEMPORARY')
        AND NOT has_database_privilege(current_user, 'ecommerce_dw', 'CREATE')
        AS ok
),
schemas_ok AS (
    SELECT
        EXISTS (
            SELECT 1 FROM pg_namespace n
            WHERE n.nspname = 'analytics'
              AND has_schema_privilege(current_user, n.oid, 'USAGE')
              AND NOT has_schema_privilege(current_user, n.oid, 'CREATE')
        )
        AND EXISTS (
            SELECT 1 FROM pg_namespace n
            WHERE n.nspname = 'public'
              AND has_schema_privilege(current_user, n.oid, 'USAGE')
              AND NOT has_schema_privilege(current_user, n.oid, 'CREATE')
        )
        AND EXISTS (
            SELECT 1 FROM pg_namespace n
            WHERE n.nspname = 'dw'
              AND NOT has_schema_privilege(current_user, n.oid, 'USAGE')
              AND NOT has_schema_privilege(current_user, n.oid, 'CREATE')
        )
        AND EXISTS (
            SELECT 1 FROM pg_namespace n
            WHERE n.nspname = 'staging'
              AND NOT has_schema_privilege(current_user, n.oid, 'USAGE')
              AND NOT has_schema_privilege(current_user, n.oid, 'CREATE')
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_namespace n
            WHERE n.nspname !~ '^pg_'
              AND n.nspname <> 'information_schema'
              AND n.nspname NOT IN ('analytics', 'public', 'dw', 'staging')
              AND (
                  has_schema_privilege(current_user, n.oid, 'USAGE')
                  OR has_schema_privilege(current_user, n.oid, 'CREATE')
              )
        ) AS ok
),
views_ok AS (
    SELECT COUNT(*) = 7 AS ok
    FROM allowed_views a
    JOIN pg_namespace n ON n.nspname = 'analytics'
    JOIN pg_class c
      ON c.relnamespace = n.oid
     AND c.relname = a.view_name
     AND c.relkind = 'v'
    WHERE has_table_privilege(current_user, c.oid, 'SELECT')
      AND NOT has_table_privilege(current_user, c.oid, 'INSERT')
      AND NOT has_table_privilege(current_user, c.oid, 'UPDATE')
      AND NOT has_table_privilege(current_user, c.oid, 'DELETE')
      AND NOT has_table_privilege(current_user, c.oid, 'TRUNCATE')
      AND NOT has_table_privilege(current_user, c.oid, 'REFERENCES')
      AND NOT has_table_privilege(current_user, c.oid, 'TRIGGER')
      AND NOT has_table_privilege(current_user, c.oid, 'MAINTAIN')
      AND NOT has_any_column_privilege(current_user, c.oid, 'INSERT')
      AND NOT has_any_column_privilege(current_user, c.oid, 'UPDATE')
      AND NOT has_any_column_privilege(current_user, c.oid, 'REFERENCES')
),
other_relations_ok AS (
    SELECT NOT EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname !~ '^pg_'
          AND n.nspname <> 'information_schema'
          AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
          AND NOT (
              n.nspname = 'analytics'
              AND c.relname IN (SELECT view_name FROM allowed_views)
              AND c.relkind = 'v'
          )
          AND (
              has_table_privilege(current_user, c.oid, 'SELECT')
              OR has_table_privilege(current_user, c.oid, 'INSERT')
              OR has_table_privilege(current_user, c.oid, 'UPDATE')
              OR has_table_privilege(current_user, c.oid, 'DELETE')
              OR has_table_privilege(current_user, c.oid, 'TRUNCATE')
              OR has_table_privilege(current_user, c.oid, 'REFERENCES')
              OR has_table_privilege(current_user, c.oid, 'TRIGGER')
              OR has_table_privilege(current_user, c.oid, 'MAINTAIN')
              OR has_any_column_privilege(current_user, c.oid, 'SELECT')
              OR has_any_column_privilege(current_user, c.oid, 'INSERT')
              OR has_any_column_privilege(current_user, c.oid, 'UPDATE')
              OR has_any_column_privilege(current_user, c.oid, 'REFERENCES')
          )
    )
    AND NOT EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname !~ '^pg_'
          AND n.nspname <> 'information_schema'
          AND c.relkind = 'S'
          AND (
              has_sequence_privilege(current_user, c.oid, 'USAGE')
              OR has_sequence_privilege(current_user, c.oid, 'SELECT')
              OR has_sequence_privilege(current_user, c.oid, 'UPDATE')
          )
    ) AS ok
),
ownership_ok AS (
    SELECT
        NOT EXISTS (
            SELECT 1 FROM pg_database d
            WHERE pg_get_userbyid(d.datdba) = current_user
        )
        AND NOT EXISTS (
            SELECT 1 FROM pg_namespace n
            WHERE pg_get_userbyid(n.nspowner) = current_user
        )
        AND NOT EXISTS (
            SELECT 1 FROM pg_class c
            WHERE pg_get_userbyid(c.relowner) = current_user
        )
        AND NOT EXISTS (
            SELECT 1 FROM pg_proc p
            WHERE pg_get_userbyid(p.proowner) = current_user
        )
        AND NOT EXISTS (
            SELECT 1 FROM pg_type ty
            WHERE pg_get_userbyid(ty.typowner) = current_user
        ) AS ok
),
direct_database_acl_ok AS (
    SELECT
        COUNT(*) = 1
        AND BOOL_AND(
            d.datname = 'ecommerce_dw'
            AND acl.privilege_type = 'CONNECT'
            AND NOT acl.is_grantable
        ) AS ok
    FROM pg_database d
    CROSS JOIN LATERAL aclexplode(d.datacl) acl
    WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
),
direct_schema_acl_ok AS (
    SELECT
        COUNT(*) = 1
        AND BOOL_AND(
            n.nspname = 'analytics'
            AND acl.privilege_type = 'USAGE'
            AND NOT acl.is_grantable
        ) AS ok
    FROM pg_namespace n
    CROSS JOIN LATERAL aclexplode(n.nspacl) acl
    WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
),
direct_relation_acl_ok AS (
    SELECT
        COUNT(*) = 7
        AND COUNT(DISTINCT c.oid) = 7
        AND BOOL_AND(
            n.nspname = 'analytics'
            AND c.relkind = 'v'
            AND c.relname IN (SELECT view_name FROM allowed_views)
            AND acl.privilege_type = 'SELECT'
            AND NOT acl.is_grantable
        ) AS ok
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN LATERAL aclexplode(c.relacl) acl
    WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
),
direct_other_acl_ok AS (
    SELECT
        NOT EXISTS (
            SELECT 1
            FROM pg_proc p
            CROSS JOIN LATERAL aclexplode(p.proacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_type ty
            CROSS JOIN LATERAL aclexplode(ty.typacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_attribute a
            CROSS JOIN LATERAL aclexplode(a.attacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_default_acl d
            CROSS JOIN LATERAL aclexplode(d.defaclacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_language l
            CROSS JOIN LATERAL aclexplode(l.lanacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_largeobject_metadata lo
            CROSS JOIN LATERAL aclexplode(lo.lomacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_foreign_data_wrapper f
            CROSS JOIN LATERAL aclexplode(f.fdwacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_foreign_server s
            CROSS JOIN LATERAL aclexplode(s.srvacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_tablespace ts
            CROSS JOIN LATERAL aclexplode(ts.spcacl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        )
        AND NOT EXISTS (
            SELECT 1
            FROM pg_parameter_acl pa
            CROSS JOIN LATERAL aclexplode(pa.paracl) acl
            WHERE acl.grantee = (SELECT oid FROM pg_roles WHERE rolname = current_user)
        ) AS ok
),
application_functions_ok AS (
    SELECT NOT EXISTS (
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid = p.pronamespace
        WHERE n.nspname IN ('analytics', 'dw', 'staging', 'public')
          AND has_function_privilege(current_user, p.oid, 'EXECUTE')
    ) AS ok
),
runtime_ok AS (
    SELECT
        current_database() = 'ecommerce_dw'
        AND current_user = 'ecommerce_api_readonly'
        AND current_setting('default_transaction_read_only')::boolean
        AND current_setting('transaction_read_only')::boolean
        AND EXISTS (
            SELECT 1 FROM pg_settings
            WHERE name = 'statement_timeout'
              AND unit = 'ms'
              AND setting::numeric = 5000
        )
        AND EXISTS (
            SELECT 1 FROM pg_settings
            WHERE name = 'lock_timeout'
              AND unit = 'ms'
              AND setting::numeric = 2000
        )
        AND EXISTS (
            SELECT 1 FROM pg_settings
            WHERE name = 'idle_in_transaction_session_timeout'
              AND unit = 'ms'
              AND setting::numeric = 30000
        )
        AS ok
)
SELECT
    COALESCE(
    role_ok.ok
    AND memberships_ok.ok
    AND database_ok.ok
    AND schemas_ok.ok
    AND views_ok.ok
    AND other_relations_ok.ok
    AND ownership_ok.ok
    AND direct_database_acl_ok.ok
    AND direct_schema_acl_ok.ok
    AND direct_relation_acl_ok.ok
    AND direct_other_acl_ok.ok
    AND application_functions_ok.ok
    AND runtime_ok.ok,
    false) AS postlogin_pass
FROM role_ok, memberships_ok, database_ok, schemas_ok,
     views_ok, other_relations_ok, ownership_ok,
     direct_database_acl_ok, direct_schema_acl_ok,
     direct_relation_acl_ok, direct_other_acl_ok,
     application_functions_ok, runtime_ok
\gset

\if :postlogin_pass
SELECT 'PASS' AS postlogin_security_verdict;
ROLLBACK;
\else
SELECT 'FAIL' AS postlogin_security_verdict;
ROLLBACK;
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif
```

### Condition d'arrêt et reprise

- Tout code non nul ou verdict autre que `PASS` arrête la procédure avant FastAPI.
- Aucun privilège supplémentaire n'est accordé pour contourner l'échec.
- Une erreur d'authentification n'entraîne aucune modification de rôle automatique.
- Une anomalie de privilège nécessite un nouvel audit et une approbation séparée.

## 9B. Procédure PowerShell/psql préparée

Les blocs SQL mutatifs, en lecture seule et de finalisation doivent être enregistrés dans cinq fichiers temporaires distincts au moment de l'exécution autorisée :

```text
$env:TEMP\phase_6_2_1_01_admin_create_nologin.sql
$env:TEMP\phase_6_2_1_02_owner_grants.sql
$env:TEMP\phase_6_2_1_03_prelogin_validate.sql
$env:TEMP\phase_6_2_1_04_postlogin_validate.sql
$env:TEMP\phase_6_2_1_05_finalize_login.sql
```

Les scripts mutatifs 01 et 02 ne doivent jamais être mélangés aux scripts de contrôle 03 et 04. Le script 05 orchestre uniquement `\password`, l'inclusion du script 03 et l'activation finale conditionnelle ; il ne duplique aucune assertion.

### Étape 1 — création `NOLOGIN`

Compte : `postgres`, superutilisateur explicitement autorisé.

```powershell
$provisionPsql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'

& $provisionPsql `
  -X -W `
  -U postgres `
  -h localhost `
  -p 5432 `
  -d ecommerce_dw `
  -v ON_ERROR_STOP=1 `
  -f "$env:TEMP\phase_6_2_1_01_admin_create_nologin.sql"

if ($LASTEXITCODE -ne 0) {
    throw 'STOP: admin role creation failed.'
}
```

Résultat attendu : rôle créé en `NOLOGIN`, paramètres enregistrés, transaction commitée. Condition d'arrêt : tout code non nul. Reprise : audit de l'existence et des attributs avant toute nouvelle action.

### Étape 2 — privilèges minimaux

Compte : `ecommerce_user`.

```powershell
& $provisionPsql `
  -X -W `
  -U ecommerce_user `
  -h localhost `
  -p 5432 `
  -d ecommerce_dw `
  -v ON_ERROR_STOP=1 `
  -f "$env:TEMP\phase_6_2_1_02_owner_grants.sql"

if ($LASTEXITCODE -ne 0) {
    throw 'STOP: owner grants failed; role must remain NOLOGIN.'
}
```

Résultat attendu : uniquement `CONNECT`, `USAGE analytics` et sept `SELECT`. Condition d'arrêt : tout code non nul. Reprise : audit des ACL ; aucune relance aveugle.

### Étape 3 — barrière préactivation

Compte : `postgres`. Script strictement en lecture seule.

```powershell
& $provisionPsql `
  -X -W `
  -U postgres `
  -h localhost `
  -p 5432 `
  -d ecommerce_dw `
  -v ON_ERROR_STOP=1 `
  -v require_password=0 `
  -f "$env:TEMP\phase_6_2_1_03_prelogin_validate.sql"

if ($LASTEXITCODE -ne 0) {
    throw 'STOP: pre-login security gate failed. Do not set password or LOGIN.'
}
```

Résultat attendu : `PASS`, `ROLLBACK`, code 0. Toute autre sortie arrête la procédure.

### Étape 4 — secret interactif et activation

Compte : `postgres`. Enregistrer exactement le script de niveau supérieur suivant dans `$env:TEMP\phase_6_2_1_05_finalize_login.sql`. `\password` reste interactif, mais l'enchaînement technique s'arrête en cas d'échec : aucune activation n'est possible si le secret ou la seconde barrière échoue.

```sql
\set ON_ERROR_STOP on

SELECT EXISTS (
    SELECT 1
    FROM pg_roles
    WHERE rolname = 'ecommerce_api_readonly'
      AND NOT rolcanlogin
) AS staged_role_is_nologin
\gset

\if :staged_role_is_nologin
\echo 'NOLOGIN precondition confirmed.'
\else
\echo 'STOP: target role is absent or already LOGIN.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

SET password_encryption = 'scram-sha-256';
\set require_password 0
\ir phase_6_2_1_03_prelogin_validate.sql

\if :prelogin_pass
\echo 'Password absence and complete pre-password gate confirmed.'
\else
\echo 'STOP: pre-password gate did not return true.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif

\password ecommerce_api_readonly

\set require_password 1
\ir phase_6_2_1_03_prelogin_validate.sql

\if :prelogin_pass
ALTER ROLE ecommerce_api_readonly LOGIN;
RESET password_encryption;
\echo 'PASS: LOGIN activated after successful security gate.'
\else
\echo 'STOP: security gate did not return true; LOGIN remains disabled.'
SELECT 1 / 0 AS deliberate_nonzero_stop;
\endif
```

`\ir` résout le script 03 relativement au répertoire du script 05. Le script 03 ne sélectionne jamais l'empreinte ; il vérifie seulement que `rolpassword` est non nul et porte le préfixe SCRAM attendu dans `pg_authid`. Il réexécute attributs, appartenances, ACL directes/effectives, fonctions et paramètres.

Lancer ensuite le script 05 comme fichier de niveau supérieur, et non par saisie fragmentée :

```powershell
& $provisionPsql `
  -X -W `
  -U postgres `
  -h localhost `
  -p 5432 `
  -d ecommerce_dw `
  -v ON_ERROR_STOP=1 `
  -f "$env:TEMP\phase_6_2_1_05_finalize_login.sql"

if ($LASTEXITCODE -ne 0) {
    throw 'STOP: password, security gate or LOGIN activation failed.'
}
```

Un FAIL du script inclus provoque une erreur SQL volontaire. Avec `ON_ERROR_STOP`, tous les scripts actifs se terminent et le processus de niveau supérieur rend un code non nul ; `ALTER ROLE ... LOGIN` n'est alors jamais atteint. La branche `\else` du script enveloppe constitue une défense supplémentaire contre une valeur fausse ou inattendue.

Condition d'arrêt : code non nul, annulation, absence de `PASS` ou état différent de `NOLOGIN` avant le secret. Reprise : le rôle reste normalement `NOLOGIN`; son état doit être réaudité avant toute action.

### Étape 5 — validation postactivation

Compte : `ecommerce_api_readonly`. Script strictement en lecture seule.

```powershell
& $provisionPsql `
  -X -W `
  -U ecommerce_api_readonly `
  -h localhost `
  -p 5432 `
  -d ecommerce_dw `
  -v ON_ERROR_STOP=1 `
  -f "$env:TEMP\phase_6_2_1_04_postlogin_validate.sql"

if ($LASTEXITCODE -ne 0) {
    throw 'STOP: post-login validation failed. Do not configure FastAPI.'
}
```

Résultat attendu : connexion réussie, sept `LIMIT 0`, verdict `PASS`, `ROLLBACK`, code 0.

### Étape 6 — FastAPI, uniquement après `PASS`

Prérequis : `DATABASE_URL` est injectée localement avec `ecommerce_api_readonly`, sans affichage du DSN et sans modification d'un fichier versionné.

```powershell
.\.venv\Scripts\python.exe -c "from sqlalchemy.engine import make_url; from src.api.core.config import Settings; s=Settings(); assert s.database_dsn is not None; assert make_url(s.database_dsn.get_secret_value()).username == 'ecommerce_api_readonly'; print('DATABASE_URL username: PASS')"
if ($LASTEXITCODE -ne 0) {
    throw 'STOP: DATABASE_URL is absent or does not use ecommerce_api_readonly.'
}

.\.venv\Scripts\python.exe -m pytest tests/api -q -W error
if ($LASTEXITCODE -ne 0) {
    throw 'STOP: API test suite failed.'
}

$env:RUN_POSTGRES_INTEGRATION_TESTS = 'true'
.\.venv\Scripts\python.exe -m pytest tests/api/test_integration_postgres.py -q -W error
$postgresIntegrationExit = $LASTEXITCODE
Remove-Item Env:RUN_POSTGRES_INTEGRATION_TESTS -ErrorAction SilentlyContinue

if ($postgresIntegrationExit -ne 0) {
    throw 'STOP: PostgreSQL integration test failed.'
}
```

Pour un test de bon fonctionnement local, dans un terminal où le secret est déjà injecté de manière sécurisée :

```powershell
.\.venv\Scripts\python.exe -m uvicorn src.api.main:app `
  --host 127.0.0.1 `
  --port 8000
```

Dans un second terminal :

```powershell
Invoke-RestMethod 'http://127.0.0.1:8000/api/v1/health/live'
Invoke-RestMethod 'http://127.0.0.1:8000/api/v1/health/ready'
```

Attendus : HTTP 200 pour la vitalité et la disponibilité. Arrêter Uvicorn avec `Ctrl+C`, puis retirer les variables sensibles du processus. Aucun DSN ne doit être imprimé.

Après tous les tests et l'arrêt d'Uvicorn :

```powershell
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
```

## 10. Cohérence de la lecture seule et des délais d'expiration

| Mécanisme | PostgreSQL rôle/base | API | Rôle |
|---|---:|---:|---|
| Transactions en lecture seule | `default_transaction_read_only=on` | option de connexion identique | défense en profondeur |
| Délai d'expiration SQL | `5s` | `DB_STATEMENT_TIMEOUT=5000` ms | borne serveur et client |
| Délai d'expiration de verrou | `2s` | aucun doublon requis | évite une longue attente de verrou |
| Inactivité en transaction | `30s` | cycle de vie contrôlé | libère les sessions oubliées |
| Connexion | — | `DB_CONNECT_TIMEOUT=5` s | borne l'établissement réseau |
| Acquisition pool | — | `DB_POOL_TIMEOUT=10` s | borne l'attente du pool |
| Pool | — | taille `5`, débordement `5` | maximum local de 10 connexions |

La sécurité principale repose sur les ACL : sans droits d'écriture ni accès à `dw`/`staging`, désactiver un paramètre de lecture seule ne donnerait pas de capacité d'écriture métier. Les paramètres et délais d'expiration limitent les erreurs et l'impact opérationnel.

Aucune `CONNECTION LIMIT` n'est ajoutée arbitrairement au rôle. Le pool applicatif local est déjà borné ; une limite serveur devra être décidée à partir du nombre futur d'instances.

### 10.1 Normalisation fiable des paramètres

PostgreSQL peut représenter une même durée sous plusieurs formes textuelles, par exemple `5s` ou `5000ms`. Les barrières ne comparent donc plus les chaînes brutes :

- `default_transaction_read_only` et `transaction_read_only` sont convertis en `boolean` ;
- les valeurs persistées acceptent les unités PostgreSQL `us`, `ms`, `s`, `min`, `h`, `d` ainsi que les nombres nus en millisecondes ;
- elles sont normalisées en millisecondes numériques avant comparaison ;
- les valeurs effectives utilisent `pg_settings.setting` avec `pg_settings.unit = 'ms'`.

La barrière préactivation lit les valeurs enregistrées dans `pg_db_role_setting`, supprime les espaces, sépare le nom et la valeur, vérifie qu'il existe exactement quatre paramètres pour `ecommerce_dw`, puis normalise les trois durées. Le contrôle postactivation lit les valeurs canoniques de la session réelle dans `pg_settings`.

Cette méthode est compatible PostgreSQL 18.1 et indépendante de l'unité d'affichage choisie par le serveur. Toute valeur absente produit `NULL`, puis `COALESCE(..., false)` ou l'agrégation globale fait échouer le verdict au lieu de laisser continuer la procédure.

### 10.2 ACL directes et privilèges effectifs

Les ACL directes sont lues avec `aclexplode` sur les ACL brutes, en remplaçant seulement `NULL` par un tableau ACL vide. `acldefault` n'est volontairement pas utilisé dans ces contrôles directs.

Contrat direct exact :

- base : une entrée `CONNECT`, sans option d'octroi ;
- schéma : une entrée `USAGE` sur `analytics`, sans option d'octroi ;
- relations : sept entrées `SELECT`, une par vue approuvée, sans option d'octroi ;
- aucune ACL directe sur fonction, type, colonne, privilège par défaut, langage, objet volumineux, enveloppeur de données étrangères, serveur étranger, espace de tables ou paramètre de configuration.

Les fonctions `has_*_privilege` restent utilisées séparément pour mesurer les privilèges effectifs. Elles incluent les droits reçus de `PUBLIC`, notamment `CONNECT`, `TEMPORARY` et `USAGE public`. Un droit direct correct ne peut donc pas masquer un droit effectif supplémentaire.

Les ACL directes et leurs `is_grantable` sont contrôlées sur les tableaux ACL bruts. Les droits `PUBLIC` ne sont pas supprimés ni recopiés dans le contrat direct : ils sont évalués séparément par les fonctions `has_*_privilege`. Cette séparation évite de confondre un privilège explicitement accordé au rôle et un droit hérité du pseudo-rôle `PUBLIC`.

### 10.3 Fonctions applicatives et limites du contrôle

Les barrières refusent tout `EXECUTE` effectif sur une fonction située dans `analytics`, `dw`, `staging` ou `public`, car aucune fonction applicative n'est requise par le contrat actuel. Elles refusent également toute ACL fonction directe au rôle.

Les fonctions intégrées de `pg_catalog` et `information_schema` sont exclues de cette interdiction : leurs permissions système, souvent accordées à `PUBLIC`, sont nécessaires au fonctionnement normal de PostgreSQL et ne constituent pas des privilèges applicatifs.

Limites documentées :

- le contrôle vérifie les ACL et l'emplacement des fonctions, pas le comportement interne d'une future fonction ;
- toute fonction applicative future nécessitera une liste d'autorisation et un audit `SECURITY DEFINER`/`search_path` séparés ;
- les droits `PUBLIC` éventuels sur d'autres bases de la grappe restent hors du périmètre de `ecommerce_dw` ;
- les objets système ne sont pas traités comme des objets métier inattendus.

Le plan refuse en revanche tout privilège direct supplémentaire au rôle sur les autres familles d'objets cataloguées ci-dessus. Il ne cherche pas à interdire les droits système intégrés ou les droits `PUBLIC` indispensables à la résolution de types, aux langages de confiance et aux fonctions internes normales.

### 10.4 Arrêt en cas d'échec et codes de sortie

Les scripts n'utilisent pas `\quit` avec un argument numérique : PostgreSQL 18.1 ne documente pas cette forme comme un moyen de choisir le code de sortie, et un `\quit` rencontré dans un fichier inclus ne termine que ce fichier.

Chaque branche `FAIL` des barrières suit donc cet ordre :

1. afficher explicitement `FAIL` ;
2. exécuter `ROLLBACK` ;
3. exécuter volontairement `SELECT 1 / 0` ;
4. laisser `ON_ERROR_STOP` terminer tous les scripts actifs et faire retourner un code `psql` non nul au processus de niveau supérieur lancé avec `-f`.

Une branche `PASS` affiche `PASS`, exécute `ROLLBACK` et se termine normalement avec le code 0. Les verdicts finaux utilisent `COALESCE(..., false)` ; une valeur SQL inattendue ou `NULL` ne peut donc pas être interprétée comme un succès. Une erreur SQL survenue avant le verdict arrête immédiatement le script ; si la transaction en lecture seule est encore ouverte, sa fermeture de connexion entraîne son abandon côté serveur.

Le script 05 est lui-même de niveau supérieur. Il inclut la barrière 03 avec `\ir`, qui résout le chemin relativement à son propre répertoire. Un échec dans la barrière incluse interrompt aussi le script 05 sous `ON_ERROR_STOP`, avant la ligne `ALTER ROLE ... LOGIN`.

## 11. Idempotence, erreurs et états partiels

| Point d'échec | État obtenu | Action autorisée |
|---|---|---|
| Précondition Étape 1 | aucune mutation | corriger le contexte puis demander validation si nécessaire |
| Transaction Étape 1 | annulation de la création et des paramètres | diagnostiquer ; ne pas relancer automatiquement |
| Après Étape 1, avant octroi des privilèges | rôle `NOLOGIN`, sans secret | exécuter l'audit du rôle puis reprendre l'Étape 2 |
| Transaction Étape 2 | annulation des privilèges accordés par cette transaction | diagnostiquer ; rôle reste `NOLOGIN` |
| Après octroi, échec `\password` | rôle `NOLOGIN` avec privilèges | corriger l'authentification puis reprendre uniquement le secret |
| Mot de passe réussi, activation échouée | rôle `NOLOGIN` avec secret et privilèges | diagnostiquer puis reprendre uniquement `LOGIN` après approbation |
| Activation réussie, validation échouée | rôle connectable | arrêter ; demander une autorisation de confinement `NOLOGIN` |

Les scripts de création s'arrêtent si le rôle existe. Les privilèges PostgreSQL sont techniquement réaccordables, mais aucune réexécution automatique n'est permise. L'état doit d'abord être audité.

Aucune suppression automatique n'est proposée. Un futur `DROP ROLE` exigerait une vérification de propriété et des dépendances ainsi qu'une approbation distincte.

## 12. Plan de validation après provisionnement

Un rapport séparé `PHASE_6_2_1_POSTGRES_PROVISIONING_VALIDATION.md` ne sera créé qu'après exécution et observation réelles.

### 12.1 Catalogues

Vérifier :

- attributs exacts du rôle ;
- absence d'appartenances ;
- absence d'objets possédés ;
- quatre paramètres rôle/base ;
- privilèges directs exacts ;
- privilèges effectifs, y compris `PUBLIC`.

### 12.2 Privilèges attendus

| Objet | Attendu |
|---|---|
| `ecommerce_dw` | `CONNECT=true`, `TEMPORARY=true` via `PUBLIC` |
| `analytics` | `USAGE=true`, `CREATE=false` |
| sept vues | `SELECT=true` |
| `dw` | `USAGE=false`, aucun `SELECT` direct |
| `staging` | `USAGE=false`, aucun `SELECT` direct |
| `public` | `USAGE=true`, `CREATE=false` |
| relations métier | aucune écriture, `TRUNCATE`, `REFERENCES`, `TRIGGER` ou `MAINTAIN` |

### 12.3 Connexion du rôle API

Avec saisie interactive du secret :

- connexion à `ecommerce_dw` ;
- `SELECT current_user` ;
- `SELECT 1` ;
- contrôles catalogues ;
- `SELECT 1 FROM analytics.<view> LIMIT 0` pour chacune des sept vues, sans extraire de ligne métier.

Les refus d'écriture et d'accès direct doivent être prouvés par `has_*_privilege`, pas par une tentative de DML.

### 12.4 FastAPI

Après validation PostgreSQL :

1. configurer localement `DATABASE_URL` sans l'afficher ni le commiter ;
2. vérifier que le nom d'utilisateur est `ecommerce_api_readonly` sans journaliser le DSN ;
3. exécuter `python -m pytest tests/api -q -W error` ;
4. activer volontairement `RUN_POSTGRES_INTEGRATION_TESTS=true` ;
5. exécuter uniquement le test PostgreSQL activé explicitement ;
6. vérifier la vitalité 200, la disponibilité 200 et la fermeture du pool ;
7. retirer les variables de processus.

Aucun test d'intégration n'est exécuté au stade actuel.

## 13. Décision sur `PUBLIC TEMPORARY`

La conservation de `PUBLIC TEMPORARY` est acceptée pour le développement local.

Compromis documenté :

- le rôle pourra créer des objets temporaires de session ;
- ces objets ne donnent pas accès aux relations `dw`/`staging` ;
- ils peuvent consommer des ressources locales ;
- aucune révocation globale n'est effectuée ;
- cette décision devra être réévaluée avant un déploiement partagé ou public.

`PUBLIC CONNECT` et `PUBLIC USAGE` sur `public` restent également inchangés.

## 14. Risques et limitations

| Risque | Gravité | Prévention |
|---|---|---|
| utilisation non autorisée de `postgres` | critique | autorisation nominative obligatoire avant connexion |
| secret exposé | critique | `\password`, aucune variable ou sortie contenant le secret |
| rôle activé avant privilèges complets | élevée | création `NOLOGIN`, activation en dernier |
| état partiel après erreur | moyenne | étapes séparées, audit avant reprise, aucune suppression automatique |
| droit temporaire public | moyenne | accepté localement, révision avant déploiement |
| privilège accordé trop largement | critique | sept vues nommées, aucun `ALL TABLES` |
| accès direct au DW | critique | aucun privilège accordé sur `dw`/`staging`, validation effective |
| `default_transaction_read_only` désactivable | moyenne | ACL comme protection principale |
| future vue non accessible | faible et souhaité | audit puis privilège explicite |
| changement de propriétaire ou de vue | élevée | réaudit avant toute évolution SQL |
| charge de requête analytique | moyenne | délais d'expiration et mesures ultérieures, aucune optimisation improvisée |
| droits `PUBLIC` sur d'autres bases de la grappe | moyenne | hors périmètre de cette base ; audit séparé avant tout déploiement partagé |

## 15. Plan d'exécution après approbation

1. Désigner explicitement le compte administrateur autorisé.
2. Ouvrir `psql -X -W` sur `ecommerce_dw` avec ce compte.
3. Exécuter exactement l'Étape 1 administrateur.
4. Arrêter en cas d'erreur ; ne pas réexécuter automatiquement.
5. Ouvrir une session séparée `ecommerce_user`.
6. Exécuter exactement l'Étape 2 d'octroi des privilèges.
7. Exécuter la barrière préactivation en lecture seule avec `postgres`.
8. Exiger verdict `PASS`, `ROLLBACK` et code 0 ; sinon arrêter.
9. Lancer le script de niveau supérieur 05 avec `postgres`.
10. Exiger son contrôle immédiat `NOLOGIN`.
11. Réexécuter dans ce script enveloppe la barrière avec `require_password=0`, qui exige aussi l'absence initiale de secret.
12. Définir le secret interactivement avec `\password`.
13. Réexécuter immédiatement la barrière avec `require_password=1` dans le même processus de niveau supérieur.
14. Exiger un second `PASS` confirmant aussi le secret SCRAM ; sinon tous les scripts actifs s'arrêtent avec un code non nul.
15. Après ce second succès explicite seulement, activer `LOGIN`.
16. Exécuter la validation postactivation avec le compte API.
17. Exiger verdict `PASS`, `ROLLBACK` et code 0 ; sinon arrêter avant FastAPI.
18. Configurer localement le secret API sans l'afficher.
19. Exécuter les tests FastAPI et PostgreSQL autorisés avec activation explicite.
20. Vérifier la vitalité, la disponibilité et la fermeture des connexions.
21. Créer le rapport de validation réel.

Si une instruction ou un compte change, une nouvelle approbation est requise.

## 16. Plan de reprise et retour arrière

Le principe est de reprendre depuis l'état observé, jamais depuis une hypothèse.

- rôle absent : reprendre uniquement après diagnostic de l'Étape 1 ;
- rôle présent `NOLOGIN` sans privilèges : auditer puis appliquer l'Étape 2 ;
- privilèges partiels impossibles dans une transaction réussie/échouée : contrôler les ACL avant toute reprise ;
- secret absent : rôle toujours `NOLOGIN`, reprendre l'opération interactive ;
- login non activé : vérifier le secret et les attributs, puis demander validation avant reprise ;
- anomalie après activation : arrêter les tests et demander l'autorisation d'exécuter `ALTER ROLE ecommerce_api_readonly NOLOGIN` comme confinement.

La révocation des privilèges et la suppression du rôle ne font pas partie du provisionnement approuvé à ce stade. Elles nécessiteraient un plan exact et une autorisation séparée.

## 17. Approbation en attente

Le présent document prépare uniquement le provisionnement. Aucune instruction mutative ou validation future des sections 7 à 9B n'a été exécutée.

Approbations encore requises :

1. utilisation interactive du compte `postgres` pour les Étapes 1, 3 et 4 ;
2. SQL exact des Étapes 1 et 2 ;
3. script et code de sortie de la barrière préactivation ;
4. séquence interactive du secret et activation `LOGIN` ;
5. script et code de sortie de la validation postactivation ;
6. lancement ultérieur des validations FastAPI.

La création du rapport `PHASE_6_2_1_POSTGRES_PROVISIONING_VALIDATION.md` reste interdite avant l'exécution et les tests réels.

## 18. Décision

### GO WITH CONDITIONS

La conception respecte le moindre privilège et transforme l'absence de `CREATEROLE` de `ecommerce_user` en séparation claire des responsabilités. La base et les vues n'ont pas besoin d'être modifiées.

Condition d'entrée de la Partie B : autorisation explicite du compte administrateur et de l'ensemble des opérations exactes présentées.
