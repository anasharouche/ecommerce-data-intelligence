# Phase 6.3 — Validation de l'API Analytics FastAPI

> Rapport de validation final de l'API Analytics locale et en lecture seule de l'E-Commerce Data Intelligence Platform.

## 1. Résumé exécutif

La Phase 6.3 complète le périmètre analytique du backend FastAPI. L'implémentation expose les sept vues PostgreSQL `analytics` validées au moyen de ressources HTTP typées et versionnées, tout en préservant leur granularité, leurs définitions métier, leur précision décimale, leur nullabilité et leur échelle de pourcentage.

L'API livrée comprend :

- deux points de terminaison opérationnels de santé ;
- sept points de terminaison Analytics ;
- une architecture modulaire `router → service → repository → PostgreSQL` ;
- une configuration typée avec Pydantic Settings ;
- un pool de connexions SQLAlchemy synchrones borné utilisant Psycopg 3 ;
- un identifiant PostgreSQL dédié et limité aux vues analytiques approuvées ;
- des réponses d'erreur centralisées qui protègent les secrets ;
- des paramètres CORS locaux restrictifs ;
- une journalisation applicative structurée ;
- des tests unitaires et API hors ligne ;
- un test d'intégration PostgreSQL à activation explicite.

La dernière exécution validée des tests a produit :

```text
114 passed, 1 skipped, 4 subtests passed in 14.74s
```

Le test ignoré correspond au module d'intégration PostgreSQL lorsque la suite standard s'exécute sans son indicateur d'environnement d'activation explicite. Ce test d'intégration a été exécuté avec succès au cours d'une session autorisée distincte. Les neuf points de terminaison HTTP ont ensuite été testés avec PostgreSQL, les sept ressources analytiques ont été comparées à des échantillons de leurs vues SQL de référence et sept requêtes négatives initiales ont renvoyé les réponses de validation ou d'erreur attendues.

### Décision

**API Analytics de la Phase 6.3 : GO pour une utilisation analytique locale en lecture seule.**

Cette décision n'autorise ni déploiement public, ni service d'inférence en production, ni chargement de modèle, ni calcul de score ML, ni alerte automatisée, ni intervention opérationnelle. L'API ML expérimentale reste hors du périmètre de cette phase.

---

## 2. Périmètre et invariants

### 2.1 Inclus

- Application FastAPI et cycle de vie.
- Configuration PostgreSQL et connexions regroupées en pool.
- Activité et disponibilité.
- Sept ressources analytiques en lecture seule.
- Validation des requêtes, filtres, tri et pagination.
- Contrats de réponse typés.
- Sérialisation décimale exacte.
- CORS, journalisation et erreurs normalisées.
- Tests hors ligne et intégration PostgreSQL à activation explicite.
- Validation réelle avec le rôle provisionné en lecture seule.

### 2.2 Exclus

- Modifications de schéma PostgreSQL ou migrations.
- Exécution de l'ETL.
- Modifications Power BI.
- Chargement de modèle ML ou inférence.
- Accès au holdout final verrouillé.
- Recalcul des métriques ML historiques.
- React.
- Authentification et autorisation des utilisateurs publics.
- Docker, orchestration, CI/CD et infrastructure de supervision.

### 2.3 Limite permanente du ML

La Phase 5 reste régie par les décisions suivantes :

- Évaluation expérimentale : **GO**.
- Généralisation : **NO-GO**.
- Préparation à la production : **NO-GO**.

Le candidat `strict_v1_logistic_top10_v1` reste expérimental. Ses scores ne constituent pas des probabilités fiables de retard et sa politique mensuelle rétrospective Top 10% n'est pas une règle d'alerte opérationnelle. La Phase 6.3 n'importe pas `src/ml`, ne charge aucun artefact `joblib`, n'accède pas au holdout final et n'expose pas les résultats ML comme des prédictions de production.

---

## 3. Progression depuis les Phases 6.1, 6.2 et 6.2.1

### 3.1 Phase 6.1 — Architecture

La Phase 6.1 a audité le dépôt et établi l'architecture du backend :

- FastAPI sous `src/api/` ;
- routes `/api/v1` versionnées ;
- routeurs légers ;
- schémas Pydantic ;
- services pour les règles de présentation et d'application ;
- dépôts de données SQLAlchemy Core ;
- accès PostgreSQL synchrone ;
- séparation stricte entre les périmètres Analytics et ML expérimental.

L'architecture a reçu la décision **GO WITH CONDITIONS**, principalement dans l'attente d'une identité PostgreSQL dédiée et d'une validation d'intégration réelle.

### 3.2 Phase 6.2 — Fondation du backend

La Phase 6.2 a implémenté :

- la fabrique d'application ;
- les paramètres typés ;
- le cycle de vie de la base de données ;
- le pool borné et les délais d'expiration ;
- l'activité et la disponibilité ;
- les contrats d'erreur ;
- CORS et la journalisation ;
- les tests hors ligne ;
- le test d'intégration `SELECT 1` à activation explicite.

À ce jalon historique, aucun point de terminaison Analytics n'existait et aucune connexion PostgreSQL réelle n'avait été revendiquée.

### 3.3 Phase 6.2.1 — Sécurité PostgreSQL

La Phase 6.2.1 a réalisé une revue statique, un audit réel des métadonnées et ACL, un audit des capacités administratives et une conception de provisionnement contrôlée par des gates. Le provisionnement final a établi le rôle dédié `ecommerce_api_readonly` et vérifié son état effectif.

Les gates de sécurité de préactivation et de postactivation se sont terminés avec `PASS` et le code de sortie de processus `0`. Le rôle a été configuré avec l'authentification SCRAM-SHA-256, `LOGIN`, sans attribut administratif, sans appartenance inattendue et avec des privilèges directs minimaux.

### 3.4 Phase 6.3 — Ressources Analytics

La Phase 6.3 a ajouté les couches réelles de dépôt de données et de service, puis exposé les sept ressources analytiques approuvées. Elle a ensuite validé les contrats HTTP hors ligne et les a testés avec l'identité PostgreSQL réelle en lecture seule.

Les conditions consignées dans les rapports propres aux phases antérieures ont donc été résolues chronologiquement. Ces rapports restent des instantanés historiques exacts de l'état au moment où chaque étape a été réalisée.

---

## 4. Architecture implémentée

```text
HTTP client
    │
    ▼
FastAPI application
    │
    ├── request ID middleware
    ├── restrictive CORS
    └── centralized exception handlers
    │
    ▼
routers
    │
    ▼
services
    │
    ▼
repositories
    │
    ▼
application-scoped SQLAlchemy engine
    │
    ▼
Psycopg 3 / bounded pool
    │
    ▼
PostgreSQL analytics views
```

### 4.1 Organisation des sources

```text
src/api/
├── main.py
├── core/
│   ├── config.py
│   ├── database.py
│   ├── exceptions.py
│   └── logging.py
├── dependencies/
│   └── database.py
├── repositories/
│   └── analytics.py
├── routers/
│   ├── analytics.py
│   └── health.py
├── schemas/
│   ├── analytics.py
│   ├── errors.py
│   └── health.py
└── services/
    └── analytics.py
```

### 4.2 Responsabilités des couches

| Couche | Responsabilité |
|---|---|
| `main` | Fabrique d'application, cycle de vie, intergiciel, CORS, enregistrement des routeurs |
| `core.config` | Configuration d'environnement typée et validation de sécurité |
| `core.database` | Cycle de vie paresseux du moteur, pool, délais d'expiration, contextes de connexion |
| `core.exceptions` | Erreurs publiques stables et gestionnaires protégeant les secrets |
| `core.logging` | Journaux applicatifs JSON minimaux |
| `dependencies` | Construction du dépôt de données et du service à l'échelle de la requête |
| `routers` | Paramètres HTTP et modèles de réponse |
| `services` | Validation des périodes, métadonnées, conversion des lignes vers les contrats |
| `repositories` | Instructions `SELECT` SQLAlchemy Core fixes |
| `schemas` | Contrats JSON publics typés et sérialisation exacte |

L'application s'importe sans ouvrir de connexion PostgreSQL. Le moteur est créé de manière paresseuse pendant le cycle de vie FastAPI et libéré à l'arrêt. Aucun nouveau moteur n'est créé pour chaque requête.

---

## 5. Dépendances

Les dépendances du backend sont isolées dans `requirements-api.txt` :

| Dépendance | Version | Rôle |
|---|---:|---|
| FastAPI | 0.165.0 | API HTTP et OpenAPI |
| Uvicorn | 0.54.0 | Serveur ASGI local |
| Pydantic | 2.14.4 | Contrats de requête et de réponse |
| pydantic-settings | 2.16.3 | Configuration d'environnement typée |
| SQLAlchemy | 2.0.58 | SQLAlchemy Core et pool de connexions |
| Psycopg | 3.3.9 | Pilote PostgreSQL synchrone |
| pytest | 9.2.0 | Tests automatisés |
| HTTPX | 0.28.1 | Tests API ASGI dans le processus |

Cet ensemble de dépendances ne réécrit pas les dépendances historiques ETL et ML.

---

## 6. Configuration et gestion des secrets

### 6.1 Paramètres de l'API

L'application prend en charge :

- `APP_NAME`;
- `APP_ENV`;
- `APP_VERSION`;
- `API_V1_PREFIX`;
- `DATABASE_URL`;
- taille du pool, débordement, délai d'acquisition et paramètres de recyclage ;
- délais de connexion et d'instruction ;
- origines CORS ;
- niveau de journalisation.

Les environnements pris en charge sont `development`, `test` et `production`.

### 6.2 Identité dédiée

`DATABASE_URL` doit utiliser l'utilisateur PostgreSQL exact :

```text
ecommerce_api_readonly
```

Le paramètre est validé lors de la construction de la configuration, puis vérifié à nouveau juste avant la création du moteur. `postgres`, `ecommerce_user` et les autres identités sont rejetés.

Les anciennes variables `DB_*` restent acceptées afin que le fichier `.env` partagé du projet puisse être analysé, mais elles ne servent jamais à construire la connexion de l'API. Une absence de `DATABASE_URL` ne provoque aucun repli vers l'identité ETL.

### 6.3 Protection des secrets

- `DATABASE_URL` is stored as `SecretStr`.
- Aucun secret réel n'apparaît dans `.env.example`.
- `.env`, `.env.*` et `*.env` sont ignorés par Git, avec une exception explicite pour `.env.example`.
- Les paramètres du moteur sont masqués par SQLAlchemy avec `hide_parameters=True`.
- Les erreurs publiques ne contiennent jamais de DSN, d'instruction SQL, de mot de passe ou de trace d'appels.
- Les journaux contiennent un nom d'événement, un identifiant de requête et un type d'exception, mais aucune chaîne de connexion.

---

## 7. Contrat PostgreSQL en lecture seule

### 7.1 Cible

| Propriété | Valeur validée |
|---|---|
| Serveur | PostgreSQL 18.1 |
| Base de données | `ecommerce_dw` |
| Hôte | `localhost` |
| Port | `5432` |
| Rôle API | `ecommerce_api_readonly` |
| Authentification | SCRAM-SHA-256 |

### 7.2 Paramètres du rôle

| Paramètre | Contrat effectif |
|---|---|
| `default_transaction_read_only` | `on` |
| `statement_timeout` | `5s` |
| `lock_timeout` | `2s` |
| `idle_in_transaction_session_timeout` | `30s` |

Le backend envoie également `default_transaction_read_only=on` et le délai d'instruction configuré lors de l'établissement de la connexion. Les paramètres applicatifs de lecture seule complètent les privilèges PostgreSQL, sans les remplacer.

### 7.3 Privilèges minimaux

Le rôle dispose uniquement de l'accès applicatif approuvé :

- `CONNECT` sur `ecommerce_dw` ;
- `USAGE` sur le schéma `analytics` ;
- `SELECT` sur les sept vues approuvées.

Il n'est propriétaire ni de la base, ni des schémas, ni des vues, ni des tables de l'entrepôt, ni des tables de staging, ni des séquences, ni des fonctions applicatives. Les gates de sécurité n'ont accepté aucune appartenance inattendue ni `WITH GRANT OPTION`.

Le comportement PostgreSQL par défaut `PUBLIC TEMPORARY` a été explicitement accepté pour le développement local pendant le provisionnement. Aucun `REVOKE` global n'a été exécuté, car il aurait pu affecter l'ETL, Power BI ou d'autres consommateurs.

### 7.4 Vues approuvées

1. `analytics.vw_global_kpis`
2. `analytics.vw_monthly_sales`
3. `analytics.vw_category_sales`
4. `analytics.vw_seller_performance`
5. `analytics.vw_delivery_performance`
6. `analytics.vw_customer_satisfaction`
7. `analytics.vw_delivery_satisfaction`

Le dépôt de données ne réalise aucune réflexion de tables arbitraires et n'exécute aucun SQL fourni par l'utilisateur. Chaque colonne sélectionnée est déclarée explicitement.

---

## 8. Pool de connexions et délais d'expiration

Les paramètres par défaut du pool sont volontairement modestes :

| Paramètre | Valeur par défaut |
|---|---:|
| Taille du pool | 5 |
| Débordement maximal | 5 |
| Délai d'acquisition du pool | 10 secondes |
| Recyclage du pool | 1,800 secondes |
| Délai de connexion | 5 secondes |
| Délai d'instruction | 5,000 millisecondes |

`pool_pre_ping=True` détecte les connexions obsolètes du pool. Les connexions sont restituées par des gestionnaires de contexte et la libération du moteur est garantie à l'arrêt de l'application.

Les trois catégories de délais restent distinctes :

- le délai de connexion limite l'établissement réseau initial ;
- le délai du pool limite l'attente d'une connexion disponible ;
- le délai d'instruction limite l'exécution SQL.

---

## 9. Points de terminaison HTTP

Tous les points de terminaison sont versionnés sous `/api/v1`.

### 9.1 Santé

| Méthode et chemin | Accès PostgreSQL | Résultat attendu |
|---|---|---|
| `GET /api/v1/health/live` | Aucun | HTTP 200, état du processus `ok` |
| `GET /api/v1/health/ready` | `SELECT 1` | HTTP 200 si disponible, sinon HTTP 503 |

L'activité reste indépendante de la configuration et de la disponibilité de la base de données.

### 9.2 Analytics

| Méthode et chemin | Vue source | Paramètres |
|---|---|---|
| `GET /api/v1/analytics/overview` | `vw_global_kpis` | Aucun |
| `GET /api/v1/analytics/sales/monthly` | `vw_monthly_sales` | `start_date`, `end_date` inclusifs et facultatifs |
| `GET /api/v1/analytics/categories` | `vw_category_sales` | `limit`, `offset`, `sort_by`, `sort_order` sur liste d'autorisation |
| `GET /api/v1/analytics/sellers` | `vw_seller_performance` | `limit`, `offset`, `sort_by`, `sort_order` sur liste d'autorisation |
| `GET /api/v1/analytics/delivery/monthly` | `vw_delivery_performance` | `start_date`, `end_date` inclusifs et facultatifs |
| `GET /api/v1/analytics/reviews/monthly` | `vw_customer_satisfaction` | `start_date`, `end_date` inclusifs et facultatifs |
| `GET /api/v1/analytics/delivery-satisfaction` | `vw_delivery_satisfaction` | Aucun |

### 9.3 Sécurité des requêtes

- Aucun `SELECT *`.
- Aucun mappage ORM des vues analytiques.
- Aucun `INSERT`, `UPDATE`, `DELETE`, DDL ou migration.
- Les valeurs de date sont des paramètres liés.
- Les champs de tri sont des énumérations adossées à des mappages de colonnes fixes.
- Le sens de tri est limité à `asc` ou `desc`.
- La taille de page est limitée à 1–100.
- Les requêtes de catégories et de vendeurs comprennent un ordre secondaire stable.
- Les ressources mensuelles sont triées chronologiquement.

Les vues conservent des granularités différentes et ne sont jamais jointes entre elles par l'API.

---

## 10. Contrats JSON

Les réponses Analytics réussies utilisent :

```json
{
  "data": {},
  "meta": {
    "scope": "all_time",
    "percentage_scale": "0-100",
    "decimal_serialization": "string"
  }
}
```

Les ressources de type liste renvoient un tableau dans `data`. Les métadonnées temporelles consignent les bornes facultatives, tandis que les métadonnées paginées consignent la limite, le décalage, le champ et le sens de tri.

### 10.1 Précision

Les valeurs PostgreSQL `numeric` sont chargées comme `Decimal` et sérialisées directement en chaînes. Aucune conversion par virgule flottante binaire n'intervient. Cela s'applique aux éléments suivants :

- montants en BRL ;
- moyennes ;
- durées décimales en jours ;
- notes moyennes des avis ;
- valeurs en pourcentage.

### 10.2 Pourcentages

Les champs de pourcentage conservent l'échelle SQL de 0–100. Ils ne sont pas convertis en fractions et ne sont pas recalculés à partir des moyennes mensuelles.

La croissance mensuelle des ventes reste une chaîne décimale exacte et peut légitimement être négative ou dépasser 100.

### 10.3 Dates et nullabilité

- Les dates utilisent le format ISO `YYYY-MM-DD`.
- SQL `NULL` devient JSON `null`.
- Une syntaxe de date invalide renvoie HTTP 422.
- Une plage de dates inversée renvoie HTTP 422 avant l'accès au dépôt de données.

---

## 11. Gestion des erreurs

Les erreurs publiques attendues utilisent une enveloppe stable :

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Safe public message",
    "request_id": "generated-request-id"
  }
}
```

| Condition | État HTTP |
|---|---:|
| Route inconnue | 404 |
| Paramètre de requête invalide | 422 |
| Plage de dates invalide | 422 |
| PostgreSQL indisponible | 503 |
| Données Analytics indisponibles | 503 |
| Erreur applicative inattendue | 500 |

Les détails de validation comprennent uniquement l'emplacement des champs et les types d'erreurs. Les valeurs soumises ne sont pas répétées. Les exceptions PostgreSQL sont encapsulées avant d'atteindre la couche de service et les réponses publiques ne contiennent aucun texte d'exception interne.

---

## 12. CORS, journalisation et exposition locale

Les origines autorisées par défaut sont :

```text
http://localhost:5173
http://127.0.0.1:5173
```

Les origines avec caractère générique sont rejetées. Les informations d'identification sont désactivées. Les méthodes autorisées sont `GET` et `OPTIONS`.

La commande de lancement local prise en charge écoute exclusivement sur l'interface de bouclage :

```powershell
python -m uvicorn src.api.main:app --host 127.0.0.1 --port 8000
```

CORS n'est pas un mécanisme d'authentification. Une écoute sur `0.0.0.0`, une exposition publique de l'API ou son placement derrière un proxy inverse externe exigent une conception de sécurité distincte.

Les journaux applicatifs utilisent un JSON compact et comprennent des identifiants de corrélation des requêtes sans valeur de configuration sensible.

---

## 13. Validation des tests automatisés

### 13.1 Commande standard

```powershell
.\.venv\Scripts\python.exe -m pytest -q -W error
```

### 13.2 Résultat validé

```text
114 passed, 1 skipped, 4 subtests passed in 14.74s
```

Ce résultat couvre la suite de tests du dépôt dans l'environnement local validé. Le module d'intégration PostgreSQL reste ignoré lors d'une exécution standard, sauf s'il reçoit à la fois un indicateur d'activation explicite et une configuration explicite de la base de données de l'API.

### 13.3 Couverture de l'API

Les tests de l'API versionnée couvrent :

- l'import sans création de ressource de base de données ;
- les métadonnées de l'application et OpenAPI ;
- l'enregistrement des routes ;
- le démarrage et la libération du cycle de vie ;
- la validation de la configuration ;
- le rejet des identités ETL et administrateur ;
- l'absence de repli sur les informations d'identification ETL ;
- le masquage des secrets ;
- la configuration d'un pool borné ;
- la création paresseuse du moteur ;
- l'encapsulation des erreurs de disponibilité et de connexion ;
- l'indépendance de l'activité ;
- le succès de la disponibilité, l'indisponibilité, le dépassement de délai et la configuration manquante ;
- les origines CORS autorisées et rejetées ;
- les erreurs HTTP, de validation et internes normalisées ;
- les sept enveloppes de réponse Analytics ;
- la précision décimale exacte ;
- l'échelle des pourcentages, les dates et les valeurs nulles ;
- les métadonnées de pagination et de tri ;
- le rejet des paramètres non sûrs ;
- les filtres temporels et les plages inversées ;
- l'assainissement des défaillances de base de données ;
- la liste d'autorisation des vues du dépôt de données ;
- l'absence de `SELECT *` et de SQL mutatif ;
- les paramètres temporels liés ;
- l'ordre secondaire stable ;
- la préservation de la granularité au niveau du service.

### 13.4 Test PostgreSQL à activation explicite

Le module à activation explicite construit les paramètres avec `_env_file=None`, crée le moteur réel, exécute uniquement `SELECT 1` et libère le moteur dans `finally`.

Il a été exécuté avec succès lors d'une exécution autorisée distincte. Il reste ignoré par défaut afin qu'une exécution normale des tests ne puisse pas se connecter accidentellement à PostgreSQL.

---

## 14. Validation réelle manuelle

La validation manuelle est présentée séparément des tests automatisés, car elle dépend de l'instance PostgreSQL locale et de son secret provisionné.

### 14.1 Conditions préalables

- PostgreSQL 18.1 exécuté localement.
- Base de données `ecommerce_dw` disponible.
- Rôle `ecommerce_api_readonly` provisionné.
- Gates de sécurité de préactivation et postactivation renvoyant `PASS` et le code de sortie `0`.
- API à l'écoute sur `127.0.0.1`.
- Aucune identité ETL ou administrateur utilisée par FastAPI.

### 14.2 Neuf points de terminaison HTTP

Les points de terminaison suivants ont renvoyé les contrats de succès attendus :

1. `/api/v1/health/live`
2. `/api/v1/health/ready`
3. `/api/v1/analytics/overview`
4. `/api/v1/analytics/sales/monthly`
5. `/api/v1/analytics/categories`
6. `/api/v1/analytics/sellers`
7. `/api/v1/analytics/delivery/monthly`
8. `/api/v1/analytics/reviews/monthly`
9. `/api/v1/analytics/delivery-satisfaction`

### 14.3 Sept comparaisons d'échantillons SQL/API

Chaque point de terminaison Analytics a été comparé à un échantillon de sa vue PostgreSQL de référence. Les comparaisons ont vérifié :

- les noms de champs ;
- la granularité des lignes ;
- l'ordre ;
- les filtres sélectionnés ;
- les valeurs entières ;
- les valeurs décimales exactes ;
- l'échelle des pourcentages ;
- les dates ISO ;
- la préservation des valeurs nulles.

Aucune valeur attendue de KPI n'a été substituée au résultat de la base : la sortie de l'API a été comparée à la réponse actuelle de la vue sur le même périmètre d'échantillon.

### 14.4 Sept tests négatifs initiaux

Les contrôles négatifs réels initiaux couvraient :

1. une limite de page inférieure au minimum autorisé ;
2. une limite de page supérieure au maximum autorisé ;
3. un décalage négatif ;
4. un champ de tri non pris en charge ;
5. un sens de tri non pris en charge ;
6. une syntaxe de date invalide ;
7. une plage temporelle inversée.

Ces requêtes ont renvoyé des réponses de validation sûres et n'ont exécuté aucun SQL non sûr.

### 14.5 Nettoyage

Après validation :

- Uvicorn a été arrêté proprement ;
- les ressources du pool ont été libérées ;
- les variables d'environnement temporaires ont été supprimées ;
- aucun privilège ou schéma PostgreSQL n'a été modifié ;
- aucune information d'identification de test n'a été écrite dans le dépôt.

---

## 15. Revue de sécurité avant versionnement

Les contrôles de publication suivants ont été vérifiés :

- `.env` et ses variantes d'environnement sont ignorés ;
- `.env.example` ne contient aucune information d'identification réelle ;
- les environnements virtuels et caches Python sont ignorés ;
- les journaux sont ignorés ;
- les jeux de données bruts, intermédiaires et traités restent exclus ;
- les fichiers Parquet restent exclus ;
- les modèles ML, fichiers `joblib` et pickle restent exclus ;
- les caches locaux et artefacts binaires Power BI restent exclus ;
- le SQL de provisionnement ne contient aucun mot de passe littéral ;
- les empreintes de mots de passe PostgreSQL ne sont pas consignées ;
- les DSN de test contiennent uniquement des valeurs factices explicites utilisées pour vérifier l'assainissement ;
- Power BI ne fait pas partie de l'ensemble de modifications du backend ;
- le holdout ML verrouillé n'est ni consulté ni publié.

---

## 16. Limites connues et risques résiduels

### 16.1 Modèle de sécurité local uniquement

L'API n'implémente ni authentification, ni autorisation, ni limitation de débit, ni terminaison TLS, ni durcissement pour un réseau public. Elle doit rester à l'écoute sur `127.0.0.1` jusqu'à la conception de ces contrôles.

### 16.2 Validation de la cible du DSN

L'application impose le nom d'utilisateur PostgreSQL exact, mais n'exige actuellement dans le code aucun hôte, port ou nom de base de données précis. Les commandes opérationnelles et la documentation utilisent la cible locale validée.

### 16.3 Vues PostgreSQL ordinaires

Les sept vues analytiques sont des vues ordinaires, non matérialisées. Leurs agrégations sous-jacentes peuvent être recalculées à chaque requête. Le délai d'instruction de cinq secondes protège le service, mais aucun test formel de charge et de concurrence n'a été réalisé.

### 16.4 Pagination

La taille de page est bornée, mais le décalage n'a pas de maximum et les réponses ne comprennent pas le nombre total de lignes. Une pagination par curseur pourrait être préférable si les volumes augmentent.

### 16.5 Filtres mensuels

Les ressources temporelles acceptent toute date valide. Les appelants doivent utiliser des dates de début de mois correspondant à la granularité des vues. L'API n'impose actuellement pas le jour `1`.

### 16.6 Automatisation de l'intégration

Le test d'intégration versionné valide la connectivité avec `SELECT 1`. L'identité, les délais, les ACL, les vues et les comparaisons API/SQL ont été validés au moyen de procédures contrôlées distinctes plutôt que par une suite permanente de tests connectés.

### 16.7 Aucun SLA de production

La réussite des tests locaux n'établit aucun objectif de latence, disponibilité, concurrence ou reprise en production.

---

## 17. Recommandations pour les phases futures

### Avant un déploiement public

1. Ajouter une authentification et une autorisation explicite.
2. Ajouter une validation des hôtes de confiance et TLS au moyen d'une couche de déploiement approuvée.
3. Définir des limites de débit et des budgets de requêtes.
4. Restreindre ou désactiver la documentation interactive de l'API en production lorsque cela convient.
5. Fixer l'hôte, le port et le nom de base de données autorisés si la topologie de déploiement est stable.
6. Ajouter des tests de charge, de concurrence, d'épuisement du pool et de dépassement de délai.
7. Ajouter des métriques, un traçage et des alertes adaptés à la production sans journaliser de données sensibles.

### Évolution Analytics

1. Décider si les filtres mensuels doivent exiger le premier jour d'un mois.
2. Évaluer la pagination par curseur pour les vendeurs.
3. Envisager les métadonnées de nombre total uniquement si le coût de leur requête est acceptable.
4. Mesurer les plans d'exécution des vues avant de proposer des index ou une matérialisation.
5. Conserver les définitions des KPI dans SQL plutôt que de les dupliquer dans les routes.

### API ML expérimentale

Tout futur périmètre ML exige une conception distincte et approuvée. Il ne doit pas :

- présenter des scores non calibrés comme des probabilités ;
- revendiquer une préparation à la production ;
- rouvrir ou réévaluer le holdout final ;
- déclencher des alertes métier automatisées ;
- modifier les artefacts historiques figés ;
- charger un modèle ou calculer un score sans autorisation explicite.

---

## 18. Exécution locale

Installer uniquement les dépendances dédiées au backend dans l'environnement virtuel prévu :

```powershell
python -m pip install -r requirements-api.txt
```

Configurer localement la connexion dédiée de l'API sans valider ni afficher son secret, puis démarrer sur l'interface de bouclage :

```powershell
python -m uvicorn src.api.main:app --host 127.0.0.1 --port 8000
```

URL locales :

- Activité : `http://127.0.0.1:8000/api/v1/health/live`
- Disponibilité : `http://127.0.0.1:8000/api/v1/health/ready`
- Interface OpenAPI : `http://127.0.0.1:8000/docs`
- JSON OpenAPI : `http://127.0.0.1:8000/openapi.json`

L'API ne doit utiliser ni le compte ETL `ecommerce_user` ni un rôle administrateur.

---

## 19. État de Git et du dépôt

Les livrables du backend de la Phase 6 doivent comprendre :

- les mises à jour d'état de `README.md` ;
- `.env.example` sans informations d'identification ;
- `requirements-api.txt`;
- les rapports d'architecture, de fondation, PostgreSQL et de validation de la Phase 6 ;
- les scripts `sql/provisioning/` sans secret ;
- `src/api/`;
- `tests/api/`.

La modification locale préexistante du fichier Power BI `pages.json` est sans rapport et doit rester en dehors du commit du backend.

Aucun jeu de données, modèle, holdout, fichier `.env`, cache, journal ou artefact Power BI binaire ne doit figurer dans le commit de la Phase 6.

---

## 20. Décision finale

### API Analytics : GO

L'API Analytics de la Phase 6.3 satisfait ses critères d'acceptation locaux :

- l'application démarre et s'arrête proprement ;
- l'activité et la disponibilité fonctionnent indépendamment ;
- le rôle dédié se connecte avec succès ;
- les neuf points de terminaison HTTP sont validés ;
- les sept ressources correspondent aux échantillons de leurs vues SQL ;
- les paramètres négatifs sont rejetés de manière sûre ;
- les décimales, pourcentages, dates et valeurs nulles conservent leurs contrats ;
- PostgreSQL reste en lecture seule ;
- aucun secret n'est validé dans Git ;
- Power BI, l'ETL, le ML et le holdout final restent protégés.

### Déploiement en production : NON AUTORISÉ

La décision GO s'applique uniquement à la phase locale achevée de l'API Analytics. Elle ne constitue pas une décision de préparation à la production et n'autorise aucune exposition publique.

### API ML expérimentale : NON IMPLÉMENTÉE

Aucun point de terminaison d'API ML, chargement de modèle, calcul de score, probabilité ou intervention automatisée ne fait partie de cette livraison. Ce périmètre reste planifié et exige une approbation distincte.
