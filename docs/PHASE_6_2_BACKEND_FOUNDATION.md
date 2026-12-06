# Phase 6.2 — Fondation du backend FastAPI

> **Statut : fondation implémentée et validée statiquement.**
> La connexion à une instance PostgreSQL réelle reste à valider avec un compte API dédié en lecture seule.

## 1. Objectif de la Phase 6.2

La Phase 6.2 crée uniquement la fondation technique du futur backend : application FastAPI, configuration typée, cycle de vie PostgreSQL, contrôles de santé, erreurs, CORS, journalisation et tests. Elle n'expose aucun KPI Analytics, aucune ressource ML et aucun calcul de score.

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
- un moteur par instance d'application, créé pendant le cycle de vie ;
- pool borné et fermé à l'arrêt ;
- configuration injectée dans les tests ;
- dépôts de données et services différés jusqu'à une fonctionnalité réelle en Phase 6.3 ;
- aucune dépendance à l'ETL, aux jeux de données, aux modèles ou au holdout ML.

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

Aucun dossier `services/` ou `repositories/` vide n'a été créé. Ces couches seront ajoutées avec les points de terminaison Analytics de la Phase 6.3.

## 4. Dépendances ajoutées

Les dépendances du backend sont isolées dans [`requirements-api.txt`](../requirements-api.txt) afin de ne pas réécrire le fichier historique `requirements.txt` des Phases 1 à 5.

| Paquet | Version | Rôle |
|---|---:|---|
| FastAPI | 0.165.0 | cadriciel ASGI et OpenAPI |
| Uvicorn | 0.54.0 | serveur ASGI local |
| Pydantic | 2.14.4 | schémas et validation |
| pydantic-settings | 2.16.3 | variables d'environnement typées |
| SQLAlchemy | 2.0.58 | moteur, pool et SQL Core |
| Psycopg | 3.3.9 | pilote PostgreSQL synchrone |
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
| Développement/test sans base de données | l'application démarre ; la disponibilité retourne 503 |
| DSN valide | le moteur paresseux est créé pendant le cycle de vie |
| Base indisponible/délai dépassé | la disponibilité retourne 503 sans détail sensible |
| Production sans `DATABASE_URL` | validation des paramètres en échec |
| Production avec CORS localhost | validation des paramètres en échec |
| Configuration ETL `DB_*` partielle | validation des paramètres en échec |

Les variables ETL historiques `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` restent compatibles en développement. En production, `DATABASE_URL` est explicitement obligatoire afin de ne pas réutiliser par défaut le compte ETL.

## 6. Variables d'environnement

| Variable | Défaut | Description |
|---|---|---|
| `APP_NAME` | `ecommerce-data-intelligence-api` | identifiant du service |
| `APP_ENV` | `development` | environnement |
| `APP_VERSION` | `0.1.0` | version de l'application |
| `API_V1_PREFIX` | `/api/v1` | version d'API |
| `DATABASE_URL` | vide | DSN SQLAlchemy PostgreSQL du compte en lecture seule |
| `DB_POOL_SIZE` | `5` | connexions permanentes maximales |
| `DB_MAX_OVERFLOW` | `5` | débordement temporaire maximal |
| `DB_POOL_TIMEOUT` | `10` s | attente maximale d'une connexion du pool |
| `DB_POOL_RECYCLE` | `1800` s | recyclage des connexions |
| `DB_CONNECT_TIMEOUT` | `5` s | établissement de connexion |
| `DB_STATEMENT_TIMEOUT` | `5000` ms | durée maximale d'une requête |
| `CORS_ALLOWED_ORIGINS` | deux origines React locales | liste d'autorisation CORS CSV ou JSON |
| `LOG_LEVEL` | `INFO` | niveau applicatif |
| `RUN_POSTGRES_INTEGRATION_TESTS` | `false` | activation explicite de l'intégration DB |

Un exemple sans secret est fourni dans [`.env.example`](../.env.example). Le vrai `.env` reste ignoré par Git.

## 7. Sécurité

- aucun mot de passe codé en dur ;
- DSN et mot de passe stockés en `SecretStr` ;
- aucun DSN écrit dans les journaux ;
- paramètres SQL masqués par `hide_parameters=True` ;
- aucune migration ou écriture SQL ;
- moteur PostgreSQL configuré en lecture seule par défaut ;
- erreurs internes transformées en message public générique ;
- détails de validation sans écho de la valeur reçue ;
- identifiant de requête généré côté serveur ;
- aucune exposition publique par défaut dans les commandes documentées.

La protection applicative ne remplace pas les permissions PostgreSQL. Le compte API doit être distinct du propriétaire de schéma et du compte de chargement ETL.

## 8. PostgreSQL en lecture seule

Le rôle API doit disposer uniquement de :

- permission de connexion à `ecommerce_dw` ;
- `USAGE` sur le schéma `analytics` ;
- `SELECT` sur les vues analytiques approuvées ;
- aucune permission de création ou d'écriture ;
- aucun accès nécessaire à `staging` pendant l'exécution de l'API.

La création du rôle et les commandes `GRANT`/`REVOKE` ne sont pas automatisées. Elles exigent une opération PostgreSQL séparée et validée.

En Phase 6.2, la seule requête d'exécution est :

```sql
SELECT 1;
```

Le test d'intégration n'interroge aucune table métier.

## 9. Pool et délais d'expiration

[`DatabaseManager`](../src/api/core/database.py) possède exactement un moteur par application.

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

Ces trois délais couvrent des étapes différentes et ne sont pas interchangeables.

## 10. Cycle de vie FastAPI

Le cycle de vie moderne de FastAPI est utilisé :

1. création du `DatabaseManager` ;
2. création du moteur SQLAlchemy si un DSN existe ;
3. service des requêtes ;
4. `engine.dispose()` à l'arrêt.

`create_engine()` est paresseux : aucune connexion réseau n'est ouverte lors de l'import ou de la construction de l'application. La première connexion n'a lieu que lors du contrôle de disponibilité ou de l'utilisation d'un futur dépôt de données.

L'import suivant est donc sûr sans PostgreSQL :

```powershell
python -c "from src.api.main import app; print(app.title)"
```

## 11. Contrôles de santé

### Activité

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

Ce point de terminaison n'appelle jamais PostgreSQL, l'ETL ou le ML.

### Disponibilité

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

Réponse HTTP 503 si la configuration manque, la base est indisponible ou un dépassement de délai survient :

```json
{
  "status": "not_ready",
  "database": "unavailable"
}
```

Une erreur de disponibilité ne modifie pas l'activité.

## 12. Contrats JSON

Les schémas Pydantic interdisent les propriétés supplémentaires pour stabiliser les réponses de santé. Toutes les réponses HTTP reçoivent un en-tête `X-Request-ID` généré par l'API.

L'application expose :

- Swagger UI : `/docs` ;
- schéma OpenAPI : `/openapi.json` ;
- exactement deux routes `/api/v1` en Phase 6.2.

`APP_VERSION` décrit la version de l'application. Le préfixe `/api/v1` versionne séparément le contrat HTTP.

## 13. Gestion des erreurs

Les gestionnaires centralisés couvrent :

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

- aucun caractère générique ;
- `allow_credentials=False` ;
- méthodes `GET` et `OPTIONS` uniquement ;
- en-têtes bornés ;
- origines de production locales interdites par validation.

CORS ne constitue ni une authentification, ni une autorisation. Une politique d'accès devra être décidée avant toute exposition publique.

## 15. Journalisation

Le journaliseur `ecommerce_api` produit des objets JSON UTF-8 contenant :

- timestamp UTC ;
- niveau ;
- nom du journaliseur ;
- message ;
- événement ;
- identifiant de requête et type d'exception lorsque pertinents.

Événements couverts : démarrage/arrêt de l'application, création/fermeture du moteur, configuration de base absente, échec de disponibilité et erreur interne.

Les journaux applicatifs n'incluent pas de mot de passe, jeton, DSN complet, paramètres SQL ou données métier.

## 16. Tests

La suite `tests/api/` couvre :

- import sans effet réseau ;
- métadonnées, OpenAPI et liste exacte des routes ;
- cycle de vie et fermeture du pool ;
- environnements et validation des paramètres ;
- rejet des paramètres invalides ;
- masquage des secrets ;
- moteur unique, pool borné et options de lecture seule ;
- `SELECT 1` comme seule requête de santé ;
- activité sans appel à la base ;
- disponibilité réussie, indisponible, délai dépassé et non configurée ;
- contrats 404, 422 et 500 ;
- absence de secrets dans les réponses ;
- CORS autorisé et refus implicite d'une origine inconnue ;
- intégration PostgreSQL à activation explicite.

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
- Avertissements : **0**

Le test ignoré est l'intégration PostgreSQL, désactivée par défaut.

Un test de bon fonctionnement Uvicorn réel a également validé :

- démarrage sur `127.0.0.1:8765` ;
- activité HTTP 200 ;
- `/docs` HTTP 200 ;
- OpenAPI avec exactement deux routes ;
- fermeture propre et libération du moteur.

Le test de bon fonctionnement n'a pas appelé la disponibilité et n'a ouvert aucune connexion PostgreSQL.

## 18. Instructions de lancement Windows

Depuis la racine du dépôt :

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-api.txt
python -m pip check
python -m uvicorn src.api.main:app --host 127.0.0.1 --port 8000 --reload
```

URLs locales :

- activité : `http://127.0.0.1:8000/api/v1/health/live`
- disponibilité : `http://127.0.0.1:8000/api/v1/health/ready`
- Swagger UI : `http://127.0.0.1:8000/docs`
- OpenAPI : `http://127.0.0.1:8000/openapi.json`

Sans `DATABASE_URL`, la disponibilité retourne volontairement 503. Pour utiliser PostgreSQL, configurer localement un DSN de compte en lecture seule dans `.env` :

```text
DATABASE_URL=postgresql+psycopg://ecommerce_api_readonly:<PASSWORD>@localhost:5432/ecommerce_dw
```

L'espace réservé doit être remplacé localement et ne doit jamais être validé dans Git.

### Test PostgreSQL à activation explicite

Uniquement après confirmation que le compte est en lecture seule :

```powershell
$env:RUN_POSTGRES_INTEGRATION_TESTS = "true"
$env:DATABASE_URL = "postgresql+psycopg://ecommerce_api_readonly:<PASSWORD>@localhost:5432/ecommerce_dw"
python -m pytest tests/api/test_integration_postgres.py -q
Remove-Item Env:RUN_POSTGRES_INTEGRATION_TESTS
Remove-Item Env:DATABASE_URL
```

Ce test exécute seulement `SELECT 1`.

## 19. Limitations et décisions ouvertes

- aucun point de terminaison Analytics ;
- aucun point de terminaison ML ou calcul de score ;
- aucune authentification, car le service reste local ;
- aucune connexion PostgreSQL réelle validée pendant cette mission ;
- rôle `ecommerce_api_readonly` non créé automatiquement ;
- aucune mesure de charge ou dimensionnement de production ;
- pas de dépôt de données/service avant la Phase 6.3 ;
- documentation OpenAPI accessible en local ; politique de production à revoir ;
- les paramètres `DB_*` historiques restent une compatibilité de développement, pas la configuration de production recommandée.

## 20. Préparation de la Phase 6.3

La fondation fournit les points d'extension nécessaires :

```text
routers → services → repositories → DatabaseResource
```

Avant Phase 6.3 :

1. créer et vérifier le rôle PostgreSQL en lecture seule ;
2. exécuter le test d'intégration à activation explicite ;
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

Aucun fichier SQL, ETL, ML, jeu de données, modèle, Power BI, README ou rapport historique n'a été modifié.

## 22. Décision

### GO WITH CONDITIONS

La fondation répond aux critères statiques et aux tests sans base : démarrage local, import sûr, activité, disponibilité simulée, pool borné, fermeture, erreurs, CORS et OpenAPI.

La condition restante est opérationnelle : provisionner un compte PostgreSQL dédié en lecture seule et exécuter volontairement le test d'intégration `SELECT 1`. Tant que ce test n'est pas réalisé, le rapport ne revendique pas une connexion réelle réussie.

La Phase 6.3 ne doit pas commencer sans validation explicite de la Phase 6.2.
