# Phase 6.3 — FastAPI Analytics API Validation

> Final validation report for the local, read-only Analytics API of the E-Commerce Data Intelligence Platform.

## 1. Executive Summary

Phase 6.3 completes the analytical scope of the FastAPI backend. The implementation exposes the seven validated PostgreSQL `analytics` views through typed, versioned HTTP resources while preserving their grains, business definitions, decimal precision, nullability, and percentage scale.

The delivered API contains:

- two operational Health endpoints;
- seven Analytics endpoints;
- a modular `router → service → repository → PostgreSQL` architecture;
- typed configuration with Pydantic Settings;
- a bounded synchronous SQLAlchemy connection pool using Psycopg 3;
- a dedicated PostgreSQL login restricted to the approved analytical views;
- centralized, secret-safe error responses;
- restrictive local CORS settings;
- structured application logging;
- offline unit and API tests;
- an explicitly opt-in PostgreSQL integration test.

The final validated test run recorded:

```text
114 passed, 1 skipped, 4 subtests passed in 14.74s
```

The skipped test is the PostgreSQL integration module when the standard suite runs without its explicit opt-in environment flag. That integration test was executed successfully in a separate authorized session. The nine HTTP endpoints were then exercised against PostgreSQL, all seven analytical resources were compared with samples from their authoritative SQL views, and seven initial negative requests returned the expected validation or error responses.

### Decision

**Phase 6.3 Analytics API: GO for local read-only analytical use.**

This decision does not authorize public deployment, a production inference service, model loading, ML scoring, automated alerts, or operational interventions. The experimental ML API remains outside this phase.

---

## 2. Scope and Invariants

### 2.1 Included

- FastAPI application and lifecycle.
- PostgreSQL configuration and pooled connections.
- Liveness and readiness.
- Seven read-only analytical resources.
- Request validation, filters, sorting, and pagination.
- Typed response contracts.
- Exact decimal serialization.
- CORS, logging, and normalized errors.
- Offline tests and opt-in PostgreSQL integration.
- Live validation against the provisioned read-only role.

### 2.2 Excluded

- PostgreSQL schema changes or migrations.
- ETL execution.
- Power BI changes.
- ML model loading or inference.
- Access to the locked final holdout.
- Recalculation of historical ML metrics.
- React.
- Authentication and authorization for public users.
- Docker, orchestration, CI/CD, and monitoring infrastructure.

### 2.3 Permanent ML Boundary

Phase 5 remains governed by the following decisions:

- Experimental Evaluation: **GO**.
- Generalization: **NO-GO**.
- Production Readiness: **NO-GO**.

The candidate `strict_v1_logistic_top10_v1` remains experimental. Its scores are not reliable delay probabilities, and its retrospective monthly Top 10% policy is not an operational alerting rule. Phase 6.3 does not import `src/ml`, load a `joblib` artifact, access the final holdout, or expose ML results as production predictions.

---

## 3. Progression from Phases 6.1, 6.2, and 6.2.1

### 3.1 Phase 6.1 — Architecture

Phase 6.1 audited the repository and established the backend architecture:

- FastAPI under `src/api/`;
- versioned `/api/v1` routes;
- thin routers;
- Pydantic schemas;
- services for presentation and application rules;
- SQLAlchemy Core repositories;
- synchronous PostgreSQL access;
- strict separation between Analytics and experimental ML scopes.

The architecture received **GO WITH CONDITIONS**, primarily pending a dedicated PostgreSQL identity and real integration validation.

### 3.2 Phase 6.2 — Backend Foundation

Phase 6.2 implemented:

- the application factory;
- typed settings;
- the database lifecycle;
- the bounded pool and timeouts;
- liveness and readiness;
- error contracts;
- CORS and logging;
- offline tests;
- the opt-in `SELECT 1` integration test.

At that historical checkpoint, no Analytics endpoint existed and no real PostgreSQL connection had been claimed.

### 3.3 Phase 6.2.1 — PostgreSQL Security

Phase 6.2.1 performed a static review, a live metadata and ACL audit, an administrative capability audit, and a gated provisioning design. The final provisioning established the dedicated `ecommerce_api_readonly` role and verified its effective state.

The preactivation and postactivation security gates completed with `PASS` and process exit code `0`. The role was configured with SCRAM-SHA-256 authentication, `LOGIN`, no administrative attributes, no unexpected memberships, and minimal direct privileges.

### 3.4 Phase 6.3 — Analytics Resources

Phase 6.3 added the real repository and service layers and exposed the seven approved analytical resources. It then validated the HTTP contracts offline and exercised them against the live read-only PostgreSQL identity.

The conditions recorded in the earlier phase-specific reports were therefore resolved chronologically. Those reports remain accurate historical snapshots of the state at the time each step was performed.

---

## 4. Implemented Architecture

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

### 4.1 Source Layout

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

### 4.2 Layer Responsibilities

| Layer | Responsibility |
|---|---|
| `main` | Application factory, lifespan, middleware, CORS, router registration |
| `core.config` | Typed environment configuration and security validation |
| `core.database` | Lazy engine lifecycle, pool, timeouts, connection contexts |
| `core.exceptions` | Stable public errors and secret-safe handlers |
| `core.logging` | Minimal JSON application logs |
| `dependencies` | Request-scoped repository and service construction |
| `routers` | HTTP parameters and response models |
| `services` | Period validation, metadata, row-to-contract mapping |
| `repositories` | Fixed SQLAlchemy Core `SELECT` statements |
| `schemas` | Typed public JSON contracts and exact serialization |

The application imports without opening a PostgreSQL connection. The engine is created lazily during the FastAPI lifespan and disposed during shutdown. A new engine is not created for each request.

---

## 5. Dependencies

The backend dependencies are isolated in `requirements-api.txt`:

| Dependency | Version | Purpose |
|---|---:|---|
| FastAPI | 0.165.0 | HTTP API and OpenAPI |
| Uvicorn | 0.54.0 | Local ASGI server |
| Pydantic | 2.14.4 | Request and response contracts |
| pydantic-settings | 2.16.3 | Typed environment configuration |
| SQLAlchemy | 2.0.58 | SQLAlchemy Core and connection pool |
| Psycopg | 3.3.9 | Synchronous PostgreSQL driver |
| pytest | 9.2.0 | Automated tests |
| HTTPX | 0.28.1 | In-process ASGI API tests |

The historical ETL and ML dependency set is not rewritten by this file.

---

## 6. Configuration and Secret Handling

### 6.1 API Settings

The application supports:

- `APP_NAME`;
- `APP_ENV`;
- `APP_VERSION`;
- `API_V1_PREFIX`;
- `DATABASE_URL`;
- pool size, overflow, acquisition timeout, and recycle settings;
- connection and statement timeouts;
- CORS origins;
- log level.

Supported environments are `development`, `test`, and `production`.

### 6.2 Dedicated Identity

`DATABASE_URL` must use the exact PostgreSQL user:

```text
ecommerce_api_readonly
```

The setting is validated when the configuration is built and checked again immediately before engine creation. `postgres`, `ecommerce_user`, and other identities are rejected.

The legacy `DB_*` variables remain accepted so that the shared project `.env` can be parsed, but they are never used to construct the API connection. There is no fallback from a missing `DATABASE_URL` to the ETL identity.

### 6.3 Secret Protection

- `DATABASE_URL` is stored as `SecretStr`.
- No real secret appears in `.env.example`.
- `.env`, `.env.*`, and `*.env` are ignored by Git, with an explicit exception for `.env.example`.
- Engine parameters are hidden through SQLAlchemy `hide_parameters=True`.
- Public errors never include a DSN, SQL statement, password, or traceback.
- Logs contain an event name, request ID, and exception type, not connection strings.

---

## 7. PostgreSQL Read-Only Contract

### 7.1 Target

| Property | Validated value |
|---|---|
| Server | PostgreSQL 18.1 |
| Database | `ecommerce_dw` |
| Host | `localhost` |
| Port | `5432` |
| API role | `ecommerce_api_readonly` |
| Authentication | SCRAM-SHA-256 |

### 7.2 Role Parameters

| Parameter | Effective contract |
|---|---|
| `default_transaction_read_only` | `on` |
| `statement_timeout` | `5s` |
| `lock_timeout` | `2s` |
| `idle_in_transaction_session_timeout` | `30s` |

The backend additionally sends `default_transaction_read_only=on` and the configured statement timeout at connection establishment. Application-level read-only settings supplement but do not replace PostgreSQL privileges.

### 7.3 Minimal Privileges

The role has only the approved application access:

- `CONNECT` on `ecommerce_dw`;
- `USAGE` on schema `analytics`;
- `SELECT` on the seven approved views.

It is not the owner of the database, schemas, views, warehouse tables, staging tables, sequences, or application functions. No unexpected membership or `WITH GRANT OPTION` was accepted by the security gates.

The PostgreSQL default `PUBLIC TEMPORARY` behavior was explicitly accepted for local development during provisioning. No global `REVOKE` was executed because it could affect ETL, Power BI, or other consumers.

### 7.4 Approved Views

1. `analytics.vw_global_kpis`
2. `analytics.vw_monthly_sales`
3. `analytics.vw_category_sales`
4. `analytics.vw_seller_performance`
5. `analytics.vw_delivery_performance`
6. `analytics.vw_customer_satisfaction`
7. `analytics.vw_delivery_satisfaction`

The repository does not reflect arbitrary tables and does not execute user-provided SQL. Every selected column is declared explicitly.

---

## 8. Connection Pool and Timeouts

Default pool settings are deliberately modest:

| Setting | Default |
|---|---:|
| Pool size | 5 |
| Maximum overflow | 5 |
| Pool acquisition timeout | 10 seconds |
| Pool recycle | 1,800 seconds |
| Connection timeout | 5 seconds |
| Statement timeout | 5,000 milliseconds |

`pool_pre_ping=True` detects stale pooled connections. Connections are returned through context managers, and engine disposal is guaranteed during application shutdown.

The three timeout classes remain distinct:

- connection timeout limits initial network establishment;
- pool timeout limits waiting for an available pooled connection;
- statement timeout limits SQL execution.

---

## 9. HTTP Endpoints

All endpoints are versioned under `/api/v1`.

### 9.1 Health

| Method and path | PostgreSQL access | Expected success |
|---|---|---|
| `GET /api/v1/health/live` | None | HTTP 200, process status `ok` |
| `GET /api/v1/health/ready` | `SELECT 1` | HTTP 200 when available, HTTP 503 otherwise |

Liveness remains independent of database configuration and availability.

### 9.2 Analytics

| Method and path | Source view | Parameters |
|---|---|---|
| `GET /api/v1/analytics/overview` | `vw_global_kpis` | None |
| `GET /api/v1/analytics/sales/monthly` | `vw_monthly_sales` | Optional inclusive `start_date`, `end_date` |
| `GET /api/v1/analytics/categories` | `vw_category_sales` | `limit`, `offset`, allowlisted `sort_by`, `sort_order` |
| `GET /api/v1/analytics/sellers` | `vw_seller_performance` | `limit`, `offset`, allowlisted `sort_by`, `sort_order` |
| `GET /api/v1/analytics/delivery/monthly` | `vw_delivery_performance` | Optional inclusive `start_date`, `end_date` |
| `GET /api/v1/analytics/reviews/monthly` | `vw_customer_satisfaction` | Optional inclusive `start_date`, `end_date` |
| `GET /api/v1/analytics/delivery-satisfaction` | `vw_delivery_satisfaction` | None |

### 9.3 Query Safety

- No `SELECT *`.
- No ORM mapping of analytical views.
- No `INSERT`, `UPDATE`, `DELETE`, DDL, or migration.
- Date values are bound parameters.
- Sort fields are enums backed by fixed column mappings.
- Sort direction is limited to `asc` or `desc`.
- Page size is limited to 1–100.
- Category and seller queries include stable secondary ordering.
- Monthly resources are sorted chronologically.

The views retain different grains and are never joined together by the API.

---

## 10. JSON Contracts

Successful Analytics responses use:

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

List resources return an array in `data`. Temporal metadata records optional bounds, while paginated metadata records limit, offset, sort field, and sort order.

### 10.1 Precision

PostgreSQL `numeric` values are loaded as `Decimal` and serialized directly to strings. No conversion through binary floating point occurs. This applies to:

- BRL amounts;
- averages;
- decimal day durations;
- average review scores;
- percentage values.

### 10.2 Percentages

Percentage fields preserve the SQL scale of 0–100. They are not converted to fractions and are not recomputed from monthly averages.

Monthly sales growth remains an exact decimal string and may legitimately be negative or exceed 100.

### 10.3 Dates and Nullability

- Dates use ISO `YYYY-MM-DD`.
- SQL `NULL` becomes JSON `null`.
- Invalid date syntax returns HTTP 422.
- A reversed date range returns HTTP 422 before repository access.

---

## 11. Error Handling

Expected public errors use a stable envelope:

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "Safe public message",
    "request_id": "generated-request-id"
  }
}
```

| Condition | HTTP status |
|---|---:|
| Unknown route | 404 |
| Invalid request parameter | 422 |
| Invalid date range | 422 |
| PostgreSQL unavailable | 503 |
| Analytics data unavailable | 503 |
| Unexpected application error | 500 |

Validation details include only field locations and error types. Submitted values are not echoed. PostgreSQL exceptions are wrapped before they reach the service layer, and public responses contain no internal exception text.

---

## 12. CORS, Logging, and Local Exposure

Default allowed origins are:

```text
http://localhost:5173
http://127.0.0.1:5173
```

Wildcard origins are rejected. Credentials are disabled. Allowed methods are `GET` and `OPTIONS`.

The supported local launch command binds exclusively to loopback:

```powershell
python -m uvicorn src.api.main:app --host 127.0.0.1 --port 8000
```

CORS is not authentication. Binding to `0.0.0.0`, exposing the API publicly, or placing it behind an external reverse proxy requires a separate security design.

Application logs use compact JSON and include request correlation identifiers without sensitive configuration values.

---

## 13. Automated Test Validation

### 13.1 Standard Command

```powershell
.\.venv\Scripts\python.exe -m pytest -q -W error
```

### 13.2 Validated Result

```text
114 passed, 1 skipped, 4 subtests passed in 14.74s
```

This result covers the repository test suite under the validated local environment. The PostgreSQL integration module remains skipped during a standard run unless it receives both an explicit activation flag and an explicit API database configuration.

### 13.3 API Coverage

The versioned API tests cover:

- import without creating a database resource;
- application metadata and OpenAPI;
- route registration;
- lifespan startup and disposal;
- configuration validation;
- rejection of ETL and administrator identities;
- absence of ETL credential fallback;
- secret masking;
- bounded pool configuration;
- lazy engine creation;
- readiness and connection error wrapping;
- liveness independence;
- readiness success, unavailability, timeout, and missing configuration;
- CORS allowed and rejected origins;
- normalized HTTP, validation, and internal errors;
- all seven Analytics response envelopes;
- exact decimal precision;
- percentage scale, dates, and nulls;
- pagination and sort metadata;
- rejection of unsafe parameters;
- temporal filters and reversed ranges;
- database failure sanitization;
- repository view allowlisting;
- absence of `SELECT *` and mutative SQL;
- bound temporal parameters;
- stable secondary ordering;
- service-level grain preservation.

### 13.4 Opt-In PostgreSQL Test

The opt-in module constructs settings with `_env_file=None`, creates the real engine, executes only `SELECT 1`, and disposes the engine in `finally`.

It was executed successfully in a separate authorized run. It remains skipped by default so that a normal test run cannot connect to PostgreSQL accidentally.

---

## 14. Manual Live Validation

Manual validation is reported separately from automated tests because it depends on the local PostgreSQL instance and its provisioned secret.

### 14.1 Preconditions

- PostgreSQL 18.1 running locally.
- Database `ecommerce_dw` available.
- Role `ecommerce_api_readonly` provisioned.
- Preactivation and postactivation security gates returning `PASS` and exit code `0`.
- API bound to `127.0.0.1`.
- No ETL or administrator identity used by FastAPI.

### 14.2 Nine HTTP Endpoints

The following endpoints returned the expected successful contracts:

1. `/api/v1/health/live`
2. `/api/v1/health/ready`
3. `/api/v1/analytics/overview`
4. `/api/v1/analytics/sales/monthly`
5. `/api/v1/analytics/categories`
6. `/api/v1/analytics/sellers`
7. `/api/v1/analytics/delivery/monthly`
8. `/api/v1/analytics/reviews/monthly`
9. `/api/v1/analytics/delivery-satisfaction`

### 14.3 Seven SQL/API Sample Comparisons

Each Analytics endpoint was compared with a sample from its authoritative PostgreSQL view. The comparisons checked:

- field names;
- row grain;
- ordering;
- selected filters;
- integer values;
- exact decimal values;
- percentage scale;
- ISO dates;
- null preservation.

No KPI expectation was substituted for the database result: the API output was compared to the current view response under the same sample scope.

### 14.4 Seven Initial Negative Tests

The initial live negative checks covered:

1. page limit below the allowed minimum;
2. page limit above the allowed maximum;
3. negative offset;
4. unsupported sort field;
5. unsupported sort direction;
6. invalid date syntax;
7. reversed temporal range.

These requests returned validation-safe responses and did not execute unsafe SQL.

### 14.5 Cleanup

After validation:

- Uvicorn was stopped cleanly;
- pooled resources were disposed;
- temporary environment variables were removed;
- no PostgreSQL privilege or schema was changed;
- no test credential was written to the repository.

---

## 15. Security Review Before Version Control

The following publication controls were verified:

- `.env` and environment variants are ignored;
- `.env.example` contains no real credential;
- virtual environments and Python caches are ignored;
- logs are ignored;
- raw, interim, and processed datasets remain excluded;
- Parquet files remain excluded;
- ML models, `joblib`, and pickle files remain excluded;
- Power BI local caches and binary artifacts remain excluded;
- provisioning SQL contains no password literal;
- PostgreSQL password hashes are not recorded;
- test DSNs contain only explicit fake values used to verify sanitization;
- Power BI is not part of the backend change set;
- the locked ML holdout is not accessed or published.

---

## 16. Known Limitations and Residual Risks

### 16.1 Local-Only Security Model

The API does not implement authentication, authorization, rate limiting, TLS termination, or public-network hardening. It must remain bound to `127.0.0.1` until those controls are designed.

### 16.2 DSN Target Validation

The application enforces the exact PostgreSQL username but does not currently require a specific host, port, or database name in code. Operational commands and documentation use the validated local target.

### 16.3 Ordinary PostgreSQL Views

The seven analytical views are ordinary views, not materialized views. Their underlying aggregations may be recalculated for each request. The five-second statement timeout protects the service, but formal load and concurrency testing has not been performed.

### 16.4 Pagination

Page size is bounded, but offset has no maximum and responses do not include a total row count. Keyset pagination may be preferable if volumes grow.

### 16.5 Monthly Filters

Temporal resources accept any valid date. Callers should use month-start dates matching the view grains. The API does not currently enforce day `1`.

### 16.6 Integration Automation

The checked-in integration test validates connectivity through `SELECT 1`. Identity, timeout, ACL, view, and API/SQL comparisons were validated through separate controlled procedures rather than one permanent connected test suite.

### 16.7 No Production SLA

Successful local tests do not establish a production latency, availability, concurrency, or recovery objective.

---

## 17. Recommendations for Future Phases

### Before Public Deployment

1. Add authentication and explicit authorization.
2. Add trusted-host validation and TLS through an approved deployment layer.
3. Define rate limits and request budgets.
4. Restrict or disable interactive API documentation in production where appropriate.
5. Pin the allowed database host, port, and name if the deployment topology is fixed.
6. Add load, concurrency, pool-exhaustion, and timeout tests.
7. Add production-grade metrics, tracing, and alerting without logging sensitive data.

### Analytics Evolution

1. Decide whether monthly filters must require the first day of a month.
2. Evaluate keyset pagination for sellers.
3. Consider total-count metadata only if its query cost is acceptable.
4. Measure view execution plans before proposing indexes or materialization.
5. Keep KPI definitions in SQL rather than duplicating them in routes.

### Experimental ML API

Any future ML scope requires a separate approved design. It must not:

- present uncalibrated scores as probabilities;
- claim production readiness;
- reopen or reevaluate the final holdout;
- trigger automated business alerts;
- modify frozen historical artifacts;
- load a model or perform scoring without explicit authorization.

---

## 18. Local Operation

Install only the dedicated backend requirements in the intended virtual environment:

```powershell
python -m pip install -r requirements-api.txt
```

Configure the dedicated API connection locally without committing or printing its secret, then start on loopback:

```powershell
python -m uvicorn src.api.main:app --host 127.0.0.1 --port 8000
```

Local URLs:

- Liveness: `http://127.0.0.1:8000/api/v1/health/live`
- Readiness: `http://127.0.0.1:8000/api/v1/health/ready`
- OpenAPI UI: `http://127.0.0.1:8000/docs`
- OpenAPI JSON: `http://127.0.0.1:8000/openapi.json`

The API must not use the ETL account `ecommerce_user` or an administrator role.

---

## 19. Git and Repository State

The Phase 6 backend deliverables are intended to include:

- `README.md` status updates;
- `.env.example` without credentials;
- `requirements-api.txt`;
- Phase 6 architecture, foundation, PostgreSQL, and validation reports;
- `sql/provisioning/` scripts without secrets;
- `src/api/`;
- `tests/api/`.

The pre-existing local modification to the Power BI `pages.json` file is unrelated and must remain outside the backend commit.

No dataset, model, holdout, `.env`, cache, log, or binary Power BI artifact belongs in the Phase 6 commit.

---

## 20. Final Decision

### Analytics API: GO

The Phase 6.3 Analytics API satisfies its local acceptance criteria:

- the application starts and shuts down cleanly;
- liveness and readiness behave independently;
- the dedicated role connects successfully;
- the nine HTTP endpoints are validated;
- the seven resources match samples from their SQL views;
- negative parameters are rejected safely;
- decimals, percentages, dates, and nulls retain their contracts;
- PostgreSQL remains read-only;
- no secret is committed;
- Power BI, ETL, ML, and the final holdout remain protected.

### Production Deployment: NOT AUTHORIZED

The GO decision applies only to the completed local Analytics API phase. It is not a production-readiness decision and does not authorize public exposure.

### Experimental ML API: NOT IMPLEMENTED

No ML API endpoint, model loading, scoring, probability, or automated intervention is part of this delivery. That scope remains planned and requires separate approval.
