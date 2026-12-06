# Phase 6.2.1 — Audit PostgreSQL réel des métadonnées et ACL

> **Périmètre : Étape B — audit réel strictement en lecture seule.**
> Aucun rôle, privilège, objet, donnée ou paramètre persistant PostgreSQL n'a été créé ou modifié pendant cette étape.

## 1. Synthèse

L'audit réel a été exécuté sur PostgreSQL **18.1**, base `ecommerce_dw`, port `5432`, avec l'utilisateur `ecommerce_user`. La session a commencé par `BEGIN TRANSACTION READ ONLY`, appliqué des délais d'expiration locaux, interrogé uniquement les catalogues système et `information_schema`, puis s'est terminée par `ROLLBACK`.

Les trois schémas métier et les sept vues attendues existent. La base, les schémas `analytics`, `dw`, `staging`, les sept vues et leurs relations sous-jacentes sont détenus par `ecommerce_user`. Les sept vues sont des vues ordinaires (`relkind = 'v'`), sans `security_invoker`, sans RLS et sans ACL explicite. Elles fonctionnent donc avec le modèle de sécurité attendu fondé sur les droits du propriétaire : un futur rôle peut recevoir `SELECT` sur les vues sans accès direct aux tables `dw`.

Le rôle `ecommerce_api_readonly` **n'existe pas**. Il n'existe donc ni attribut, appartenance, paramètre, objet possédé ni privilège effectif à auditer pour ce rôle.

Les ACL ne donnent aucun droit à `PUBLIC` sur `analytics`, `dw`, `staging` ou leurs relations. `PUBLIC` possède toutefois les droits PostgreSQL par défaut suivants :

- `CONNECT` sur `ecommerce_dw` ;
- `TEMPORARY` sur `ecommerce_dw` ;
- `USAGE` sur le schéma `public`.

`PUBLIC` ne possède pas `CREATE` sur `public`. Aucun privilège par défaut personnalisé n'est enregistré dans `pg_default_acl`.

Le droit `PUBLIC TEMPORARY` est le seul écart bloquant vis-à-vis d'une interprétation stricte de « aucune création d'objet », car PostgreSQL ne permet pas d'opposer un `DENY` individuel à un droit reçu via `PUBLIC`. Sa révocation globale pourrait affecter l'ETL, Power BI ou d'autres utilisateurs et n'est ni proposée ni exécutée dans cette étape.

**Décision : GO WITH CONDITIONS.** Le provisionnement minimal peut être soumis à approbation, à condition de décider explicitement si les tables temporaires de session sont acceptées. Si elles sont interdites, une analyse d'impact et une autorisation distinctes sont requises avant toute révocation à `PUBLIC`.

## 2. Méthode de connexion

Le client identifié était :

```text
C:\Program Files\PostgreSQL\18\bin\psql.exe
psql (PostgreSQL) 18.1
```

La connexion a été lancée manuellement par l'utilisateur depuis son terminal VS Code :

```text
Host: localhost
Port: 5432
Database: ecommerce_dw
Username: ecommerce_user
Authentication: password entered interactively by the user
```

Le mot de passe n'a jamais été demandé dans le chat, lu depuis `.env`, transmis à Codex, écrit dans le script ou enregistré dans la sortie.

Options de protection utilisées :

- `-X` pour ignorer un éventuel `psqlrc` ;
- `-W` pour forcer l'invite interactive ;
- `ON_ERROR_STOP=1` ;
- fichier SQL temporaire hors du dépôt ;
- sortie temporaire hors du dépôt.

## 3. Protection et complétude de l'exécution

Le script contenait exactement le cadre suivant :

```sql
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '5000ms';
SET LOCAL lock_timeout = '2000ms';
-- Requêtes de catalogues uniquement
ROLLBACK;
```

Contrôles de la seconde exécution :

| Contrôle | Résultat |
|---|---|
| Lignes de sortie | 487 |
| Taille | 46 145 octets |
| SHA-256 de la sortie | `10CF5D4E78BAD4DA2B4E2C3F23F22BAE5A370F61027E93F016A082C412FB489D` |
| `BEGIN` présent | oui |
| Deux `SET` locaux présents | oui |
| Sections rôles, vues, dépendances et ACL | complètes |
| `ERROR` ou `FATAL` | aucun |
| Dernière ligne | `ROLLBACK` |

Le code de sortie numérique du processus lancé dans le terminal utilisateur n'a pas été redirigé vers le fichier et ne peut pas être lu a posteriori. Il n'est donc pas inventé. Avec `ON_ERROR_STOP=1`, l'exécution des dernières requêtes puis l'émission finale de `ROLLBACK` démontrent néanmoins qu'aucune erreur SQL n'a interrompu la seconde exécution.

La première tentative s'était arrêtée avant les ACL sur une clause de tri de la requête de dépendances de fonctions. La connexion s'était fermée dans une transaction en lecture seule et avait donc annulé automatiquement cette transaction. La seconde tentative corrigée est la seule utilisée pour les constats réels finaux.

## 4. Instance PostgreSQL confirmée

| Élément | Résultat réel |
|---|---|
| Base | `ecommerce_dw` |
| Utilisateur courant | `ecommerce_user` |
| Version serveur | PostgreSQL `18.1` |
| Port serveur | `5432` |
| Instance en recovery | non (`false`) |

Ces résultats confirment les valeurs documentées par `AGENTS.md`, le README et les rapports des Phases 3, 4 et 6.

## 5. Schémas et propriétaires

| Schéma | Propriétaire | ACL brute | Droits `PUBLIC` effectifs |
|---|---|---|---|
| `analytics` | `ecommerce_user` | `NULL` | aucun |
| `dw` | `ecommerce_user` | `NULL` | aucun |
| `staging` | `ecommerce_user` | `NULL` | aucun |
| `public` | `pg_database_owner` | propriétaire `USAGE, CREATE`; `PUBLIC USAGE` | `USAGE` seulement |

La base `ecommerce_dw` est également détenue par `ecommerce_user`. Elle autorise les connexions et ne fixe aucune limite de connexion au niveau base (`datconnlimit = -1`).

Conséquences :

- `ecommerce_user` est un rôle propriétaire et ne doit pas être utilisé à l'exécution par FastAPI ;
- un nouveau rôle ordinaire ne reçoit aucun `USAGE` automatique sur `analytics`, `dw` ou `staging` ;
- un nouveau rôle ne peut pas créer d'objet persistant dans `public`, car `PUBLIC CREATE` est absent ;
- `USAGE` sur `public` ne donne pas à lui seul accès aux objets qu'il pourrait contenir.

## 6. État du rôle `ecommerce_api_readonly`

Le rôle n'existe pas dans `pg_roles`.

Les requêtes suivantes ont donc correctement retourné zéro ligne :

- attributs `LOGIN`, `SUPERUSER`, `CREATEDB`, `CREATEROLE`, `REPLICATION`, `BYPASSRLS`, `INHERIT` ;
- appartenances directes et transitives ;
- membres éventuels du rôle ;
- paramètres rôle/base ;
- objets possédés ;
- privilèges effectifs sur la base, les schémas et les relations.

Il n'existe aucun rôle historique à modifier ou écraser. Le chemin approprié est une création minimale, après approbation explicite.

## 7. Vérification des sept vues analytiques

| Vue | Existe | Type | Propriétaire | `reloptions` | RLS |
|---|---:|---|---|---|---|
| `analytics.vw_global_kpis` | oui | vue ordinaire (`v`) | `ecommerce_user` | aucune | non |
| `analytics.vw_monthly_sales` | oui | vue ordinaire (`v`) | `ecommerce_user` | aucune | non |
| `analytics.vw_category_sales` | oui | vue ordinaire (`v`) | `ecommerce_user` | aucune | non |
| `analytics.vw_seller_performance` | oui | vue ordinaire (`v`) | `ecommerce_user` | aucune | non |
| `analytics.vw_delivery_performance` | oui | vue ordinaire (`v`) | `ecommerce_user` | aucune | non |
| `analytics.vw_customer_satisfaction` | oui | vue ordinaire (`v`) | `ecommerce_user` | aucune | non |
| `analytics.vw_delivery_satisfaction` | oui | vue ordinaire (`v`) | `ecommerce_user` | aucune | non |

Les 81 colonnes attendues sont présentes avec les types cohérents avec les scripts et le modèle TMDL : dates pour les mois, textes pour catégories/statuts/identifiants, `bigint` ou `numeric` pour comptes, montants et ratios.

Empreintes réelles des définitions normalisées par `pg_get_viewdef` :

| Vue | MD5 | Longueur |
|---|---|---:|
| `vw_category_sales` | `07e313910596d0817b8a469602623373` | 1 033 |
| `vw_customer_satisfaction` | `bbeac0900de4c81f4e8659fd19da6cec` | 1 765 |
| `vw_delivery_performance` | `aed05fdf49f3727bd4337c54eb19a6ea` | 1 363 |
| `vw_delivery_satisfaction` | `84f7082fb09088d7ec86385951a31058` | 1 050 |
| `vw_global_kpis` | `d16d5165ea502ab769ad813962a6e72e` | 1 957 |
| `vw_monthly_sales` | `c6d74b80ed83bf888b6c8fba116274e2` | 2 888 |
| `vw_seller_performance` | `6c12017806ed82798088d44e224cdad6` | 1 834 |

Ces empreintes servent de référence pour détecter une dérive future. Elles ne sont pas comparables directement aux fichiers SQL bruts, car `pg_get_viewdef` normalise la syntaxe.

## 8. Options de sécurité des vues

Les sept lignes ont :

- `reloptions = NULL` ;
- `relrowsecurity = false` ;
- `relforcerowsecurity = false` ;
- `relacl = NULL`.

`security_invoker` n'est donc pas activé. Les vues utilisent le comportement par défaut fondé sur leur propriétaire : les droits sur les relations `dw` sous-jacentes sont vérifiés avec leur propriétaire `ecommerce_user`.

Le futur rôle API a seulement besoin de :

- `USAGE` sur `analytics` ;
- `SELECT` sur chacune des sept vues.

Il n'a pas besoin de `USAGE` sur `dw` ni de `SELECT` sur ses tables. Accorder ces droits directs élargirait inutilement l'exposition et reste interdit.

## 9. Dépendances des vues

Les 16 dépendances relationnelles réelles correspondent aux scripts versionnés :

| Vue | Relations `dw` référencées |
|---|---|
| `vw_global_kpis` | `fact_orders`, `fact_order_items`, `fact_payments`, `fact_reviews` |
| `vw_monthly_sales` | `fact_orders`, `fact_order_items` |
| `vw_category_sales` | `dim_product`, `fact_order_items` |
| `vw_seller_performance` | `dim_seller`, `fact_order_items`, `fact_orders` |
| `vw_delivery_performance` | `fact_orders` |
| `vw_customer_satisfaction` | `fact_orders`, `fact_reviews` |
| `vw_delivery_satisfaction` | `fact_orders`, `fact_reviews` |

Toutes les relations référencées ont `relkind = 'r'`. Aucune dépendance vers `staging`, `public`, une vue matérialisée ou une relation étrangère n'a été trouvée.

La requête `pg_depend` consacrée aux fonctions a retourné zéro ligne. Les définitions versionnées utilisent uniquement des fonctions et agrégats PostgreSQL intégrés ; aucune fonction utilisateur ou fonction `SECURITY DEFINER` personnalisée n'a été identifiée.

## 10. ACL de la base et droits `PUBLIC`

La base a `datacl = NULL`, ce qui applique les ACL PostgreSQL par défaut :

| Bénéficiaire | Privilège | Option d'octroi |
|---|---|---:|
| `PUBLIC` | `CONNECT` | non |
| `PUBLIC` | `TEMPORARY` | non |
| `ecommerce_user` | `CONNECT` | non |
| `ecommerce_user` | `CREATE` | non |
| `ecommerce_user` | `TEMPORARY` | non |

### 10.1 `PUBLIC CONNECT`

Tout rôle PostgreSQL disposant de `LOGIN` peut tenter de se connecter à `ecommerce_dw`, sous réserve de l'authentification HBA. Cela ne lui donne aucun droit sur `analytics`, `dw` ou `staging`.

Un `GRANT CONNECT` direct au rôle API reste recommandé : il documente explicitement son contrat et continuera à fonctionner si une politique future retire `CONNECT` à `PUBLIC`.

### 10.2 `PUBLIC TEMPORARY`

Tout rôle connecté peut créer des objets temporaires dans sa session. Ces objets ne donnent aucun accès direct aux tables `dw` ou `staging` et disparaissent en fin de session, mais ils constituent tout de même une capacité de création et peuvent consommer des ressources.

PostgreSQL n'implémente pas de privilège négatif individuel. Un `REVOKE TEMPORARY ... FROM ecommerce_api_readonly` serait inefficace tant que `PUBLIC` conserve le droit. La seule correction serait une révocation globale à `PUBLIC`, avec d'éventuels privilèges de remplacement aux consommateurs qui en ont besoin.

Cette correction globale n'est pas incluse : son impact sur ETL, Power BI et autres utilisateurs doit être évalué séparément.

## 11. ACL des schémas et relations

### 11.1 Schémas

| Schéma | `PUBLIC USAGE` | `PUBLIC CREATE` | Propriétaire |
|---|---:|---:|---|
| `analytics` | non | non | `ecommerce_user` |
| `dw` | non | non | `ecommerce_user` |
| `staging` | non | non | `ecommerce_user` |
| `public` | oui | non | `pg_database_owner` |

Le schéma `public` suit donc la configuration sécurisée des versions PostgreSQL récentes : consultation de noms autorisée, création réservée au propriétaire de la base.

### 11.2 Relations

L'expansion de 207 lignes d'ACL couvre :

- les sept vues `analytics` ;
- les dimensions, faits et séquences `dw` ;
- les dix tables `staging`.

Elle ne montre que les privilèges implicites du propriétaire `ecommerce_user`. Aucun privilège `PUBLIC` ou tiers n'apparaît sur ces objets. Les ACL brutes des sept vues sont `NULL`, ce qui confirme l'absence de privilèges explicites.

Les privilèges propriétaire affichés sur les vues (`INSERT`, `UPDATE`, etc.) proviennent de `acldefault` et ne signifient pas que ces vues agrégées sont nécessairement modifiables. Aucun de ces privilèges ne sera accordé au rôle API.

## 12. Privilèges par défaut

`pg_default_acl` a retourné zéro ligne.

Il n'existe donc aucun `ALTER DEFAULT PRIVILEGES` personnalisé enregistré. Les nouveaux objets suivent les valeurs PostgreSQL par défaut de leur propriétaire.

Conséquence importante : un futur objet ajouté dans `analytics` ne sera pas automatiquement lisible par le rôle API. C'est le comportement souhaité pour une liste d'autorisation stricte. Toute nouvelle vue devra être auditée puis faire l'objet d'un `GRANT SELECT` explicite.

## 13. Comparaison avec l'audit statique

| Élément | Étape A | Résultat réel Étape B |
|---|---|---|
| Base/hôte/port | documentés | base et port confirmés ; connexion locale utilisée |
| Version | historique 18.1 | confirmée 18.1 |
| Propriétaire base | inconnu | `ecommerce_user` |
| Propriétaires schémas | partiellement déduits | `analytics`, `dw`, `staging` = `ecommerce_user` |
| Propriétaires vues | probablement `ecommerce_user` | confirmé sur les sept |
| Type des vues | ordinaire dans les scripts | sept `relkind='v'` |
| `security_invoker` | absent des scripts | absent sur l'instance |
| Rôle API | inconnu | inexistant |
| ACL `PUBLIC` métier | inconnues | aucune sur les trois schémas et leurs relations |
| `PUBLIC CREATE` sur `public` | inconnu | absent |
| `PUBLIC TEMPORARY` | risque probable | confirmé |
| Privilèges par défaut | inconnus | aucun personnalisé |
| Dépendances | extraites des scripts | 16 dépendances conformes |

Aucun écart de définition ou de sécurité inattendu n'a été identifié. Le risque `PUBLIC TEMPORARY` anticipé est confirmé et devient une décision explicite avant provisionnement.

## 14. Risques résiduels

| Risque | Gravité | État | Mesure requise |
|---|---|---|---|
| Création de tables temporaires via `PUBLIC` | moyenne | confirmé | accepter explicitement ou mener une analyse globale séparée |
| Connexion à la base ouverte à tous les rôles LOGIN via `PUBLIC` | moyenne | confirmé | acceptable localement ou revue globale future |
| Compte propriétaire réutilisé par l'API | critique | évitable | utiliser exclusivement le nouveau rôle dédié |
| Privilège futur trop large | élevée | évitable | privilèges nominatifs sur sept vues, jamais `ALL TABLES` |
| Accès direct à `dw`/`staging` | critique | absent actuellement | ne jamais le concéder au rôle API |
| Nouvelle vue non auditée | élevée | comportement sûr par défaut | privilège explicite après revue |
| Secret dans script/log | critique | absent | conserver `\password` et l'injection locale |
| SCRAM/HBA non contrôlé par cet audit | élevée | à confirmer | validation DBA avant création du secret |
| Opérateur sans `CREATEROLE` | moyenne | inconnu | utiliser un opérateur explicitement autorisé |
| Coût des vues ordinaires | moyenne | non mesuré | mesurer en Phase 6.3 sans modifier le schéma |

## 15. Script final de provisionnement proposé — non exécuté

Le script suivant est adapté aux résultats réels. Il doit être exécuté uniquement après validation des conditions de la section 16. Il s'arrête si la base change ou si le rôle apparaît entre l'audit et le provisionnement.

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
\echo 'STOP: ecommerce_api_readonly already exists; audit before any change.'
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

Ce script n'inclut aucun droit sur `dw`/`staging`, aucun `GRANT ALL`, aucun `ALTER DEFAULT PRIVILEGES` et aucun `REVOKE` global. Le `GRANT CONNECT` direct est volontaire même si `PUBLIC` le fournit actuellement.

## 16. Prérequis avant exécution

1. Approuver explicitement la création du rôle et les trois familles de privilèges.
2. Décider si `PUBLIC TEMPORARY` est accepté pour cette API locale.
3. Si les objets temporaires sont interdits, réaliser d'abord une analyse d'impact globale ; ne pas ajouter une révocation improvisée au script.
4. Confirmer que l'opérateur de provisionnement possède `CREATEROLE` et les droits d'octroi nécessaires.
5. Confirmer la politique `pg_hba.conf` et l'utilisation de SCRAM sans révéler de secret.
6. Exécuter avec `psql -X -W` et saisie interactive du mot de passe.
7. Conserver Power BI, ETL et les autres consommateurs inchangés.
8. Ne configurer `DATABASE_URL` qu'après validation après provisionnement.

## 17. Plan de vérification après provisionnement

Après une future exécution approuvée, ouvrir une nouvelle session d'audit en lecture seule et vérifier :

### 17.1 Attributs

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

Attendu : `LOGIN=true`; tous les attributs administratifs `false`; `INHERIT=false`.

### 17.2 Appartenances et propriétés

- aucun parent dans `pg_auth_members` ;
- aucun membre du rôle ;
- aucun schéma, relation, fonction ou base possédé par le rôle.

### 17.3 Privilèges effectifs

```sql
SELECT
    has_database_privilege(
        'ecommerce_api_readonly', 'ecommerce_dw', 'CONNECT'
    ) AS can_connect,
    has_database_privilege(
        'ecommerce_api_readonly', 'ecommerce_dw', 'TEMPORARY'
    ) AS can_create_temp;

SELECT
    nspname,
    has_schema_privilege(
        'ecommerce_api_readonly', oid, 'USAGE'
    ) AS can_use,
    has_schema_privilege(
        'ecommerce_api_readonly', oid, 'CREATE'
    ) AS can_create
FROM pg_namespace
WHERE nspname IN ('analytics', 'dw', 'staging', 'public')
ORDER BY nspname;
```

Attendus :

- connexion possible ;
- `TEMPORARY=true` tant que le droit reste public, avec exception documentée ;
- `analytics`: `USAGE=true`, `CREATE=false` ;
- `dw`/`staging`: `USAGE=false`, `CREATE=false` ;
- `public`: `USAGE=true`, `CREATE=false` via les ACL actuelles ;
- `SELECT=true` uniquement sur les sept vues parmi les objets métier ;
- aucun droit d'écriture, `TRUNCATE`, `REFERENCES`, `TRIGGER` ou `MAINTAIN`.

### 17.4 Paramètres rôle/base

Vérifier dans `pg_db_role_setting` :

- `default_transaction_read_only=on` ;
- `statement_timeout=5s` ;
- `lock_timeout=2s` ;
- `idle_in_transaction_session_timeout=30s`.

## 18. Plan de test FastAPI/PostgreSQL

Après validation des privilèges et configuration locale sécurisée :

1. fournir `DATABASE_URL` uniquement dans le processus ou `.env` ignoré ;
2. utiliser le driver `postgresql+psycopg` ;
3. exécuter volontairement uniquement [`tests/api/test_integration_postgres.py`](../tests/api/test_integration_postgres.py) ;
4. confirmer `SELECT 1`, la disponibilité HTTP 200 et l'activité HTTP 200 ;
5. vérifier la fermeture du pool ;
6. retirer les variables de processus ;
7. tester l'accès aux vues dans une mission distincte, sans requête métier non bornée ;
8. prouver le refus d'accès à `dw`/`staging` par les catalogues plutôt que par une tentative d'écriture.

Aucun test d'intégration API n'a été lancé pendant l'audit réel.

## 19. Préservation et sécurité

Pendant cette étape :

- aucun `CREATE ROLE`, `ALTER ROLE`, `GRANT` ou `REVOKE` exécuté ;
- aucun DDL ou DML exécuté ;
- aucune vue analytique ni table métier interrogée ;
- aucun secret lu ou enregistré ;
- aucun fichier Power BI, SQL, FastAPI, ETL ou ML modifié ;
- aucun jeu de données, modèle ou holdout consulté ;
- aucun test ML ou API exécuté ;
- aucun fichier indexé ;
- aucun commit ou push effectué.

## 20. État Git

La seule nouvelle entrée autorisée par cette étape est :

```text
?? docs/PHASE_6_2_1_POSTGRES_LIVE_AUDIT.md
```

Elle s'ajoute aux modifications locales préexistantes de Phase 6.1/6.2, à l'audit statique et au changement Power BI protégé. Aucun de ces fichiers n'est modifié par ce rapport.

## 21. Décision finale

### GO WITH CONDITIONS

Les conditions de sécurité essentielles sont satisfaites pour un rôle limité aux vues :

- instance et base confirmées ;
- rôle cible absent ;
- vues ordinaires avec droits du définisseur conformes ;
- propriétaires cohérents ;
- aucune permission publique sur les schémas ou relations métier ;
- aucun default privilege personnalisé ;
- aucun accès direct à `dw`/`staging` nécessaire.

La condition restante est explicite : accepter `PUBLIC TEMPORARY` pour le service local, ou autoriser une analyse d'impact globale avant toute révocation. Le script de provisionnement ne doit pas être exécuté avant cette décision et une autorisation séparée.

La Phase 6.3 ne doit pas commencer pendant cette étape.
