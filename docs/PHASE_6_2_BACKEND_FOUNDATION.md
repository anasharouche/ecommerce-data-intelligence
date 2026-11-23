# Phase 6.2 — FastAPI Backend Foundation

> **Statut : fondation implémentée et validée statiquement.**
> La connexion à une instance PostgreSQL réelle reste à valider avec un compte API dédié en lecture seule.

## 1. Objectif de la Phase 6.2

La Phase 6.2 crée uniquement la fondation technique du futur backend : application FastAPI, configuration typée, cycle de vie PostgreSQL, health checks, erreurs, CORS, logging et tests. Elle n'expose aucun KPI Analytics, aucune ressource ML et aucun scoring.

Cette implémentation suit l'architecture approuvée dans [`PHASE_6_1_BACKEND_ARCHITECTURE.md`](PHASE_6_1_BACKEND_ARCHITECTURE.md) : routes minces, infrastructure centralisée et accès PostgreSQL synchrone via SQLAlchemy Core et Psycopg 3.

## 2. Architecture réellement implémentée

```text
HTTP /api/v1
    └── routers/health.py
            ├── liveness sans dépendance
            └── readiness → DatabaseResource
                               └── DatabaseManager
                                      └── SQLAlchemy Engine
                                             └── Psycopg 3 / PostgreSQL
```

Principes appliqués :

- application factory `create_app()` ;
- import de `src.api.main` sans connexion réseau ;
- un engine par instance d'application, créé au lifespan ;
- pool borné et fermé au shutdown ;
- configuration injectée dans les tests ;
- repositories et services différés jusqu'à une fonctionnalité réelle en Phase 6.3 ;
- aucune dépendance à l'ETL, aux datasets, aux modèles ou au holdout ML.

## 3. Arborescence

```text
src/api/
├── __init__.py
├── main.py
├── core/
│   ├── __init__.py
│   ├── config.py
│   ├── database.py
│   ├── exceptions.py
│   └── logging.py
├── dependencies/
│   ├── __init__.py
│   └── database.py
├── routers/
│   ├── __init__.py
│   └── health.py
└── schemas/
    ├── __init__.py
    ├── errors.py
    └── health.py

tests/api/
├── __init__.py
├── conftest.py
├── test_app.py
├── test_config.py
├── test_database.py
├── test_errors.py
├── test_health.py
└── test_integration_postgres.py

docs/PHASE_6_2_BACKEND_FOUNDATION.md
requirements-api.txt
.env.example
```

Aucun dossier `services/` ou `repositories/` vide n'a été créé. Ces couches seront ajoutées avec les endpoints Analytics de la Phase 6.3.

## 4. Dépendances ajoutées

Les dépendances du backend sont isolées dans [`requirements-api.txt`](../requirements-api.txt) afin de ne pas réécrire le fichier historique `requirements.txt` des Phases 1 à 5.

| Paquet | Version | Rôle |
|---|---:|---|
| FastAPI | 0.165.0 | framework ASGI et OpenAPI |
| Uvicorn | 0.54.0 | serveur ASGI local |
| Pydantic | 2.14.4 | schémas et validation |
| pydantic-settings | 2.16.3 | variables d'environnement typées |
| SQLAlchemy | 2.0.58 | engine, pool et SQL Core |
| Psycopg | 3.3.9 | driver PostgreSQL synchrone |
| pytest | 9.2.0 | tests automatisés |
| httpx | 0.28.1 | client ASGI des tests |

Psycopg et httpx étaient déjà présents dans `.venv`. Les autres paquets ont été installés uniquement dans cet environnement virtuel après résolution à blanc. `pip check` ne signale aucun conflit.

Installation reproductible :

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-api.txt
python -m pip check
```

## 5. Configuration

[`Settings`](../src/api/core/config.py) hérite de `BaseSettings` et prend en charge les environnements :

- `development` ;
- `test` ;
- `production`.

La configuration peut être injectée directement dans `create_app(settings=...)`, ce qui permet aux tests de ne pas dépendre de l'environnement global.

Comportements :

| Situation | Comportement |
|---|---|
| Développement/test sans DB | l'application démarre ; readiness retourne 503 |
| DSN valide | l'engine paresseux est créé au lifespan |
| DB indisponible/timeout | readiness retourne 503 sans détail sensible |
| Production sans `DATABASE_URL` | validation des settings en échec |
| Production avec CORS localhost | validation des settings en échec |
| Configuration ETL `DB_*` partielle | validation des settings en échec |

Les variables ETL historiques `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` restent compatibles en développement. En production, `DATABASE_URL` est explicitement obligatoire afin de ne pas réutiliser par défaut le compte ETL.

## 6. Variables d'environnement

| Variable | Défaut | Description |
|---|---|---|
| `APP_NAME` | `ecommerce-data-intelligence-api` | identifiant du service |
| `APP_ENV` | `development` | environnement |
| `APP_VERSION` | `0.1.0` | version de l'application |
| `API_V1_PREFIX` | `/api/v1` | version d'API |
| `DATABASE_URL` | vide | DSN SQLAlchemy PostgreSQL du compte read-only |
| `DB_POOL_SIZE` | `5` | connexions permanentes maximales |
| `DB_MAX_OVERFLOW` | `5` | débordement temporaire maximal |
| `DB_POOL_TIMEOUT` | `10` s | attente maximale d'une connexion du pool |
| `DB_POOL_RECYCLE` | `1800` s | recyclage des connexions |
| `DB_CONNECT_TIMEOUT` | `5` s | établissement de connexion |
| `DB_STATEMENT_TIMEOUT` | `5000` ms | durée maximale d'une requête |
| `CORS_ALLOWED_ORIGINS` | deux origines React locales | allowlist CORS CSV ou JSON |
| `LOG_LEVEL` | `INFO` | niveau applicatif |
| `RUN_POSTGRES_INTEGRATION_TESTS` | `false` | activation explicite de l'intégration DB |

Un exemple sans secret est fourni dans [`.env.example`](../.env.example). Le vrai `.env` reste ignoré par Git.

## 7. Sécurité

- aucun mot de passe codé en dur ;
- DSN et mot de passe stockés en `SecretStr` ;
- aucun DSN écrit dans les logs ;
- paramètres SQL masqués par `hide_parameters=True` ;
- aucune migration ou écriture SQL ;
- moteur PostgreSQL configuré en lecture seule par défaut ;
- erreurs internes transformées en message public générique ;
- détails de validation sans écho de la valeur reçue ;
- identifiant de requête généré côté serveur ;
- aucune exposition publique par défaut dans les commandes documentées.

La protection applicative ne remplace pas les permissions PostgreSQL. Le compte API doit être distinct du propriétaire de schéma et du compte de chargement ETL.

## 8. PostgreSQL read-only

Le rôle API doit disposer uniquement de :

- permission de connexion à `ecommerce_dw` ;
- `USAGE` sur le schéma `analytics` ;
- `SELECT` sur les vues analytiques approuvées ;
- aucune permission de création ou d'écriture ;
- aucun accès nécessaire à `staging` pendant le runtime API.

La création du rôle et les commandes `GRANT`/`REVOKE` ne sont pas automatisées. Elles exigent une opération PostgreSQL séparée et validée.

En Phase 6.2, la seule requête runtime est :

```sql
SELECT 1;
```

Le test d'intégration n'interroge aucune table métier.

## 9. Pool et timeouts

[`DatabaseManager`](../src/api/core/database.py) possède exactement un engine par application.

| Mécanisme | Paramètre | Effet |
|---|---|---|
| Pool permanent | `pool_size=5` | limite de base |
| Débordement | `max_overflow=5` | capacité temporaire bornée |
| Acquisition | `pool_timeout=10` | attente d'une connexion libre |
| Recyclage | `pool_recycle=1800` | renouvelle les connexions anciennes |
| Pré-vérification | `pool_pre_ping=True` | écarte une connexion morte |
| Connexion | `connect_timeout=5` | limite l'établissement réseau |
| SQL | `statement_timeout=5000` | limite la durée des requêtes |

Psycopg reçoit également :

```text
default_transaction_read_only=on
```

Ces trois timeouts couvrent des étapes différentes et ne sont pas interchangeables.

## 10. Cycle de vie FastAPI

Le lifespan moderne de FastAPI est utilisé :

1. création du `DatabaseManager` ;
2. création de l'engine SQLAlchemy si un DSN existe ;
3. service des requêtes ;
4. `engine.dispose()` au shutdown.

`create_engine()` est paresseux : aucune connexion réseau n'est ouverte lors de l'import ou de la construction de l'application. La première connexion n'a lieu que lors de readiness ou d'un futur repository.

L'import suivant est donc sûr sans PostgreSQL :

```powershell
python -c "from src.api.main import app; print(app.title)"
```

## 11. Health checks

### Liveness

```http
GET /api/v1/health/live
```

Réponse HTTP 200 :

```json
{
  "status": "ok",
  "service": "ecommerce-data-intelligence-api",
  "version": "0.1.0"
}
```

Ce endpoint n'appelle jamais PostgreSQL, l'ETL ou le ML.

### Readiness

```http
GET /api/v1/health/ready
```

Réponse HTTP 200 lorsque `SELECT 1` réussit :

```json
{
  "status": "ready",
  "database": "available"
}
```

Réponse HTTP 503 si la configuration manque, la base est indisponible ou un timeout survient :

```json
{
  "status": "not_ready",
  "database": "unavailable"
}
```

Une erreur readiness ne modifie pas liveness.

## 12. Contrats JSON

Les schémas Pydantic interdisent les propriétés supplémentaires pour stabiliser les réponses de santé. Toutes les réponses HTTP reçoivent un en-tête `X-Request-ID` généré par l'API.

L'application expose :

- Swagger UI : `/docs` ;
- schéma OpenAPI : `/openapi.json` ;
- exactement deux routes `/api/v1` en Phase 6.2.

`APP_VERSION` décrit la version de l'application. Le préfixe `/api/v1` versionne séparément le contrat HTTP.

## 13. Gestion des erreurs

Les handlers centralisés couvrent :

- `APIError` attendu ;
- `HTTPException` ;
- `RequestValidationError` ;
- exception interne inattendue.

Contrat public :

```json
{
  "error": {
    "code": "INTERNAL_SERVER_ERROR",
    "message": "Internal server error",
    "request_id": "00000000-0000-0000-0000-000000000000"
  }
}
```

Les erreurs de validation peuvent ajouter une liste `details` contenant uniquement l'emplacement et le type d'erreur. Les valeurs reçues, tracebacks, SQL et secrets ne sont pas renvoyés.

Le test d'erreur interne utilise `raise_app_exceptions=False` pour vérifier la réponse publique. Les autres tests conservent le comportement par défaut afin qu'une erreur de programmation échoue réellement.

## 14. CORS

Origines autorisées par défaut :

```text
http://localhost:5173
http://127.0.0.1:5173
```

Configuration :

- aucune wildcard ;
- `allow_credentials=False` ;
- méthodes `GET` et `OPTIONS` uniquement ;
- en-têtes bornés ;
- origines de production locales interdites par validation.

CORS ne constitue ni une authentification, ni une autorisation. Une politique d'accès devra être décidée avant toute exposition publique.

## 15. Logging

Le logger `ecommerce_api` produit des objets JSON UTF-8 contenant :

- timestamp UTC ;
- niveau ;
- nom du logger ;
- message ;
- événement ;
- identifiant de requête et type d'exception lorsque pertinents.

Événements couverts : démarrage/arrêt de l'application, création/fermeture de l'engine, configuration DB absente, échec readiness et erreur interne.

Les logs applicatifs n'incluent pas de mot de passe, token, DSN complet, paramètres SQL ou données métier.

## 16. Tests

La suite `tests/api/` couvre :

- import sans effet réseau ;
- metadata, OpenAPI et liste exacte des routes ;
- cycle de vie et fermeture du pool ;
- environnements et validation des settings ;
- rejet des paramètres invalides ;
- masquage des secrets ;
- engine unique, pool borné et options read-only ;
- `SELECT 1` comme seule requête de santé ;
- liveness sans appel DB ;
- readiness disponible, indisponible, timeout et non configurée ;
- contrats 404, 422 et 500 ;
- absence de secrets dans les réponses ;
- CORS autorisé et refus implicite d'une origine inconnue ;
- intégration PostgreSQL opt-in.

Les tests utilisent `httpx.AsyncClient` avec `ASGITransport`, sans serveur externe ni base réelle.

## 17. Résultats des tests

Commandes exécutées :

```powershell
python -m compileall -q src/api tests/api
python -m pytest tests/api -q -W error
python -m pip check
```

Résultats :

```text
34 passed, 1 skipped in 0.20s
No broken requirements found.
```

- Réussis : **34**
- Échoués : **0**
- Ignorés : **1**
- Warnings : **0**

Le test ignoré est l'intégration PostgreSQL, désactivée par défaut.

Un smoke test Uvicorn réel a également validé :

- démarrage sur `127.0.0.1:8765` ;
- liveness HTTP 200 ;
- `/docs` HTTP 200 ;
- OpenAPI avec exactement deux routes ;
- fermeture propre et disposition de l'engine.

Le smoke test n'a pas appelé readiness et n'a ouvert aucune connexion PostgreSQL.

## 18. Instructions de lancement Windows

Depuis la racine du dépôt :

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-api.txt
python -m pip check
python -m uvicorn src.api.main:app --host 127.0.0.1 --port 8000 --reload
```

URLs locales :

- liveness : `http://127.0.0.1:8000/api/v1/health/live`
- readiness : `http://127.0.0.1:8000/api/v1/health/ready`
- Swagger UI : `http://127.0.0.1:8000/docs`
- OpenAPI : `http://127.0.0.1:8000/openapi.json`

Sans `DATABASE_URL`, readiness retourne volontairement 503. Pour utiliser PostgreSQL, configurer localement un DSN de compte read-only dans `.env` :

```text
DATABASE_URL=postgresql+psycopg://ecommerce_api_readonly:<PASSWORD>@localhost:5432/ecommerce_dw
```

Le placeholder doit être remplacé localement et ne doit jamais être commité.

### Test PostgreSQL opt-in

Uniquement après confirmation que le compte est read-only :

```powershell
$env:RUN_POSTGRES_INTEGRATION_TESTS = "true"
$env:DATABASE_URL = "postgresql+psycopg://ecommerce_api_readonly:<PASSWORD>@localhost:5432/ecommerce_dw"
python -m pytest tests/api/test_integration_postgres.py -q
Remove-Item Env:RUN_POSTGRES_INTEGRATION_TESTS
Remove-Item Env:DATABASE_URL
```

Ce test exécute seulement `SELECT 1`.

## 19. Limitations et décisions ouvertes

- aucun endpoint Analytics ;
- aucun endpoint ML ou scoring ;
- aucune authentification, car le service reste local ;
- aucune connexion PostgreSQL réelle validée pendant cette mission ;
- rôle `ecommerce_api_readonly` non créé automatiquement ;
- aucune mesure de charge ou dimensionnement production ;
- pas de repository/service avant Phase 6.3 ;
- documentation OpenAPI accessible en local ; politique production à revoir ;
- les settings `DB_*` historiques restent une compatibilité de développement, pas la configuration production recommandée.

## 20. Préparation de la Phase 6.3

La fondation fournit les points d'extension nécessaires :

```text
routers → services → repositories → DatabaseResource
```

Avant Phase 6.3 :

1. créer et vérifier le rôle PostgreSQL read-only ;
2. exécuter le test d'intégration opt-in ;
3. approuver les contrats JSON Analytics ;
4. confirmer les vues autorisées et budgets de latence ;
5. conserver les règles de granularité de Phase 6.1.

Aucun de ces travaux n'est commencé dans cette phase.

## 21. État Git

La Phase 6.2 reste locale et non indexée. Le changement Power BI préexistant et le rapport Phase 6.1 sont conservés sans modification.

Fichiers de périmètre Phase 6.2 :

- `src/api/**` ;
- `tests/api/**` ;
- `docs/PHASE_6_2_BACKEND_FOUNDATION.md` ;
- `.env.example` ;
- `requirements-api.txt`.

Aucun fichier SQL, ETL, ML, dataset, modèle, Power BI, README ou rapport historique n'a été modifié.

## 22. Décision

### GO WITH CONDITIONS

La fondation répond aux critères statiques et aux tests sans base : démarrage local, import sûr, liveness, readiness simulée, pool borné, fermeture, erreurs, CORS et OpenAPI.

La condition restante est opérationnelle : provisionner un compte PostgreSQL dédié en lecture seule et exécuter volontairement le test d'intégration `SELECT 1`. Tant que ce test n'est pas réalisé, le rapport ne revendique pas une connexion réelle réussie.

La Phase 6.3 ne doit pas commencer sans validation explicite de la Phase 6.2.
