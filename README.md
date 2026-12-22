# E-Commerce Data Intelligence Platform

> End-to-End Data Engineering, Analytics, Business Intelligence, Machine Learning, APIs and React dashboards.

This portfolio project turns the public Brazilian Olist e-commerce dataset into a documented data intelligence platform: raw CSV files are profiled, transformed into typed Parquet datasets, loaded into a PostgreSQL dimensional warehouse, exposed through validated SQL views, Power BI dashboards, and a React interface backed by read-only FastAPI endpoints, and used in an experimental delivery-delay modeling study.

Phases 1 through 5 are complete and published. Phase 6.1 architecture, Phase 6.2 backend foundation, Phase 6.3 Analytics API, and Phase 6.4 Historical ML Insights API are complete and published. The clean committed-tree API reproduction, minimal Python 3.12.10 environment, and snapshot portability gates passed for Phase 6.4 Commit B. The Machine Learning candidate did not demonstrate sufficient generalization and is **not ready for production**. The React interface is implemented locally, with five Analytics pages, Historical ML Insights, and System Status. Phase 7.8 passed local acceptance. Phase 7 was completed and published on GitHub on December 22, 2026, at commit `1a5e2e91bf225cf835a078ae2b8a7b2f596eb03b`. **Public deployment is not approved.** Orchestration and monitoring remain future work.

To run the application locally, start with the [seven application pages](#phase-7--react-application), [API setup](#9-run-the-local-read-only-apis) and [frontend setup](#10-run-the-local-frontend). The `main` branch includes all seven pages.

## Table of Contents

1. [Project Overview](#project-overview)
2. [Project Objectives](#project-objectives)
3. [End-to-End Architecture](#end-to-end-architecture)
4. [Technology Stack](#technology-stack)
5. [Dataset](#dataset)
6. [Project Phases](#project-phases)
7. [Phase 1 — Data Exploration](#phase-1--data-exploration)
8. [Phase 2 — ETL Pipeline](#phase-2--etl-pipeline)
9. [Phase 3 — PostgreSQL Data Warehouse](#phase-3--postgresql-data-warehouse)
10. [Phase 4 — SQL Analytics & Power BI](#phase-4--sql-analytics--power-bi)
11. [Phase 5 — Machine Learning](#phase-5--machine-learning)
12. [Phase 6 — FastAPI Analytics and Historical ML Insights](#phase-6--fastapi-analytics-and-historical-ml-insights)
13. [Phase 7 — React Application](#phase-7--react-application)
14. [Key Business Metrics](#key-business-metrics)
15. [Repository Structure](#repository-structure)
16. [Getting Started](#getting-started)
17. [Testing & Validation](#testing--validation)
18. [Current Status & Roadmap](#current-status--roadmap)
19. [Project Documentation](#project-documentation)
20. [Maintaining This README](#maintaining-this-readme)
21. [Conclusion](#conclusion)

## Project Overview

Olist operated an online marketplace connecting customers and sellers across Brazil. Its public dataset describes orders, products, sellers, customers, payments, reviews, delivery events, and geolocation data.

This project uses those operational records to build a traceable decision-support workflow. It addresses six questions:

- How reliable are the source data, identifiers, timestamps, and relationships?
- How can the raw files be transformed without losing valid business events?
- How should multiple business grains be modeled and reconciled in PostgreSQL?
- How can commercial, seller, delivery, and customer-experience indicators be presented accurately in Power BI and React?
- Can delivery delays be ranked from information available at order creation, under strict temporal validation?
- How can validated analytics be exposed safely through a typed, read-only HTTP API?

The repository includes the code, tests, contracts, and documentation for the experimental ML study, the read-only Analytics API, and the locally validated Historical ML Insights API and the React client. Generated datasets and model artifacts remain local and are excluded from Git. The ML Insights API reads a frozen historical JSON publication resource; it does not load a trained model, perform inference, score orders, or trigger operational alerts.

## Project Objectives

- Assess source-data quality, missing values, duplicates, keys, and referential integrity.
- Build a reproducible Python ETL pipeline for type conversion, normalization, enrichment, and validation.
- Persist ten curated datasets in Parquet format.
- Load controlled staging tables and a PostgreSQL dimensional warehouse.
- Publish analytics-ready SQL views with explicit business rules and grains.
- Centralize reusable DAX measures in a version-controlled Power BI semantic model.
- Deliver interactive dashboards for executive, sales, seller, delivery, and satisfaction analysis.
- Build leakage-aware ML datasets and feature contracts for delivery-delay prediction.
- Evaluate an experimental candidate with temporal backtesting and one locked final holdout.
- Document negative generalization and production-readiness decisions as first-class outcomes.
- Expose the seven validated analytics views through a secure, typed FastAPI interface.
- Publish approved frozen ML metadata, aggregate evaluation evidence, and limitations without model serving or inference.

## End-to-End Architecture

```mermaid
flowchart LR
    A["Olist CSV files"] --> B["Python ETL<br/>pandas"]
    B --> C["Curated Parquet datasets"]
    C --> D["PostgreSQL<br/>staging"]
    D --> E["Dimensional warehouse<br/>dw"]
    E --> F["Seven analytics views<br/>analytics"]
    F --> G["Power BI semantic model<br/>TMDL"]
    G --> H["Four dashboards<br/>PBIR"]
    E --> I["Versioned ML datasets<br/>feature contracts"]
    I --> J["Temporal training and backtesting<br/>scikit-learn"]
    J --> K["Frozen experimental results<br/>not production-ready"]
    F --> L["FastAPI Analytics API<br/>read-only"]
    K --> P["Frozen historical JSON<br/>publication resource"]
    P --> O["FastAPI Historical ML Insights API<br/>read-only, no inference"]
    L --> M["React dashboards<br/>local"]
    O --> M
    Q["FastAPI Health"] --> M
    B -. "planned" .-> N["Airflow orchestration<br/>and monitoring"]

    classDef planned fill:#f5f5f5,stroke:#777,stroke-dasharray:5 5;
    class N planned;
```

The layers deliberately remain separate. Staging preserves the ETL outputs, the `dw` schema stores atomic dimensional facts, and the `analytics` schema exposes purpose-built aggregates for Business Intelligence and the Analytics API. The analytics views have different grains and are not connected through unproven relationships in Power BI. The Historical ML Insights API follows a separate runtime path from a packaged, validated snapshot and has no runtime connection to a trained model artifact.

## Technology Stack

| Area | Technologies used |
|---|---|
| Exploration | Python 3.12, Jupyter Notebook, pandas, NumPy, Matplotlib, Seaborn |
| ETL and storage | Python, pandas, PyArrow, Parquet |
| Database loading | Psycopg 3, python-dotenv, PostgreSQL `COPY` |
| Data warehouse and analytics | PostgreSQL, SQL |
| Business Intelligence | Power BI Desktop, DAX, PBIP, PBIR, TMDL |
| Machine Learning | scikit-learn, SciPy, joblib, temporal backtesting |
| Backend API | FastAPI, Pydantic v2, SQLAlchemy 2.x Core, Psycopg 3, Uvicorn, HTTPX |
| Frontend | React, TypeScript, Vite, TanStack Query, Zod, Decimal.js, Tailwind CSS, Apache ECharts |
| Frontend testing | Vitest, Mock Service Worker (MSW), Playwright, Axe |
| Version control | Git, GitHub |

The repository does not currently implement Docker, Airflow, a CI/CD pipeline, or a production inference service. The ML API publishes frozen historical aggregates.

## Dataset

The project uses the [Brazilian E-Commerce Public Dataset by Olist](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce).

The nine source CSV files contain **1,550,922 rows** in total and cover:

- orders and their lifecycle timestamps;
- customers and sellers;
- order items and products;
- payments;
- customer reviews;
- geolocation by Brazilian ZIP-code prefix;
- Portuguese-to-English product-category translations.

The 99,441 orders were purchased between **2016-09-04** and **2018-10-17**. The broader warehouse date dimension extends beyond that purchase window because it also covers relevant delivery, shipping, and review events.

For the supervised delivery-delay study, **96,470 orders** are eligible (**approximately 97.01%** of the 99,441 historical orders). This population contains **6,534 delayed orders** and 89,936 on-time deliveries. The remaining 2,971 orders have no admissible observed target and are not converted into negative examples.

Important source-data characteristics include missing delivery timestamps, sparse review text, repeated review identifiers, multiple reviews for some orders, duplicated geolocation rows, and a small number of unusable coordinates. The project preserves legitimate event multiplicity instead of applying indiscriminate deduplication.

## Project Phases

| Phase | Description | Status | Documentation |
|---|---|---|---|
| Phase 1 | Data Exploration & Data Quality | Completed | [Technical report](docs/PHASE_1_DATA_EXPLORATION.md) |
| Phase 2 | ETL & Data Processing | Completed | [Technical report](docs/PHASE_2_DATA_CLEANING_ETL.md) |
| Phase 3 | PostgreSQL Data Warehouse | Completed | [Technical report](docs/PHASE_3_DATA_WAREHOUSE.md) |
| Phase 4 | SQL Analytics & Business Intelligence | Completed | [Technical report](docs/PHASE_4_SQL_ANALYTICS_BI.md) |
| Phase 5 | Machine Learning — Delivery Delay Prediction | Completed — Experimental | [Consolidated report](docs/PHASE_5_MACHINE_LEARNING.md) |
| Phase 6.1 | Backend Architecture | Completed | [Architecture report](docs/PHASE_6_1_BACKEND_ARCHITECTURE.md) |
| Phase 6.2 | FastAPI Backend Foundation | Completed | [Foundation report](docs/PHASE_6_2_BACKEND_FOUNDATION.md) |
| Phase 6.3 | Read-Only Analytics API | Completed, validated, and published | [Analytics API validation](docs/PHASE_6_3_API_VALIDATION.md) |
| Phase 6.4 | Historical ML Insights API | Completed, validated, and published | [ML Insights API report](docs/PHASE_6_4_ML_INSIGHTS_API.md) |
| Phase 7 | React Dashboard | Validated locally and published on GitHub | [Run the local frontend](#10-run-the-local-frontend) |
| Phase 8 | Orchestration & Monitoring | Planned | — |

## Phase 1 — Data Exploration

The exploration notebook and inspection utilities establish the source-data contract before transformation. The work includes dataset dimensions and types, missing-value profiling, primary-key candidates, foreign-key coverage, status distributions, timestamp consistency, and duplicate analysis.

Key findings include:

- all six tested relationships between the core datasets had zero unmatched references;
- 814 extra occurrences of duplicated `review_id` values were identified across 1,603 rows;
- the composite key `(review_id, order_id)` had no duplicates;
- 547 orders had multiple reviews, confirming that review multiplicity is a business event rather than a simple duplicate-removal problem;
- eight delivered orders had no recorded delivery timestamp;
- six cancelled orders had a delivery timestamp;
- geolocation contained 261,831 fully duplicated rows.

Phase 1 identifies these issues but does not claim to clean them. Its decisions are implemented and tested in the ETL phase.

Main deliverables:

- [`notebooks/01_olist_data_exploration.ipynb`](notebooks/01_olist_data_exploration.ipynb)
- [`src/inspect_dataset.py`](src/inspect_dataset.py)
- [Phase 1 report](docs/PHASE_1_DATA_EXPLORATION.md)

## Phase 2 — ETL Pipeline

The Python pipeline reads the nine source CSV files, applies domain-specific transformations, validates row conservation, and writes ten curated Parquet datasets.

| Module | Responsibility |
|---|---|
| [`config/paths.py`](config/paths.py) | Centralized local paths and source-file mapping |
| [`src/etl/extract.py`](src/etl/extract.py) | CSV existence checks, loading, and extraction errors |
| [`src/etl/transform.py`](src/etl/transform.py) | Type conversion, normalization, aggregation, geolocation enrichment, and quality flags |
| [`src/etl/pipeline.py`](src/etl/pipeline.py) | Transformation sequence, row-count checks, and Parquet export |
| [`src/etl/load.py`](src/etl/load.py) | Transactional loading from Parquet into PostgreSQL staging |

Implemented transformations include:

- coercion and validation of order, shipping, and review timestamps;
- numeric normalization for prices, freight, payments, installments, dimensions, and coordinates;
- item-level calculation of `price + freight_value`;
- order-level payment and review aggregates without removing the atomic tables;
- product-category translation and missing-category flags;
- coordinate filtering and ZIP-prefix aggregation;
- customer and seller enrichment with GPS coordinates and coverage indicators;
- normalization of empty review text while preserving all valid review rows.

The ten Parquet outputs contain **767,816 rows**. They include both atomic and aggregated payment and review tables because the two grains support different downstream controls and use cases.

The pipeline is intentionally batch-oriented: it rewrites its Parquet outputs and does not yet provide incremental processing, atomic directory replacement, or production orchestration.

## Phase 3 — PostgreSQL Data Warehouse

PostgreSQL separates controlled ingestion from analytical modeling:

```mermaid
flowchart LR
    A["10 Parquet datasets"] --> B["10 staging tables"]
    B --> C["4 dimensions"]
    B --> D["4 fact tables"]
    C --> D
    D --> E["Validation and reconciliation"]
```

The warehouse is a **fact constellation**, not a strict single-star schema. Multiple facts preserve the original grains and share conformed dimensions where the relationship is valid.

### Dimensional model

| Object | Grain | Rows |
|---|---|---:|
| `dw.dim_customer` | One source `customer_id` | 99,441 |
| `dw.dim_product` | One product | 32,951 |
| `dw.dim_seller` | One seller | 3,095 |
| `dw.dim_date` | One calendar day | 1,314 |
| `dw.fact_orders` | One order | 99,441 |
| `dw.fact_order_items` | One order item | 112,650 |
| `dw.fact_payments` | One payment sequence | 103,886 |
| `dw.fact_reviews` | One review event | 99,224 |

The `dw` schema contains **552,002 rows** across these dimensions and facts. Surrogate keys support dimensional joins, while unique business keys, foreign keys, checks, and validation queries protect integrity.

The staging loader uses PostgreSQL `COPY ... FROM STDIN` in batches of 5,000 rows inside a transaction. It requires empty staging tables. Downstream `ON CONFLICT DO NOTHING` clauses prevent duplicate inserts but do not constitute a full incremental-update strategy.

Delivery delay is calculated by comparing calendar dates, so a delivery made on the estimated date is not incorrectly classified as late because of its time of day.

## Phase 4 — SQL Analytics & Power BI

### Analytics layer

Seven PostgreSQL views expose documented, BI-ready grains:

| View | Analytical purpose |
|---|---|
| `analytics.vw_global_kpis` | One-row global KPI reference |
| `analytics.vw_monthly_sales` | Monthly commercial performance |
| `analytics.vw_category_sales` | Product-category sales and item volume |
| `analytics.vw_seller_performance` | Commercial and delivery performance by seller |
| `analytics.vw_delivery_performance` | Monthly delivery outcomes |
| `analytics.vw_customer_satisfaction` | Monthly review and satisfaction indicators |
| `analytics.vw_delivery_satisfaction` | Satisfaction by delivery status |

The analytics validation script defines 12 reconciliations against the warehouse facts. Rates are calculated from summed numerators and denominators rather than by averaging precomputed percentages.

### Power BI project

The report is stored as a version-controlled Power BI Project:

- **PBIP** provides the project entry point;
- **PBIR** stores the report and visual definitions as text-based JSON;
- **TMDL** stores the semantic model, tables, partitions, formatting, and DAX measures.

The semantic model imports the seven analytics views and centralizes six measures:

- `Total Sales`
- `Total Orders`
- `Average Order Value`
- `Delay Rate`
- `On-Time Delivery Rate`
- `Customer Satisfaction Rate`

No artificial relationship is created between aggregated views with incompatible grains. Slicer scope is controlled by compatible fields and explicit visual interactions.

### Dashboards

All four 1920 × 1080 dashboards are complete and were functionally validated in Power BI Desktop.

| Dashboard | Business purpose |
|---|---|
| **Executive Overview** | Executive summary of sales, orders, delivery reliability, satisfaction, monthly sales, and leading categories |
| **Sales & Product Analytics** | Monthly sales and order trends, category revenue, item volumes, and partial Top-10 sales share |
| **Seller Performance** | Seller activity, sales, orders, geography, and delay-rate analysis with a minimum evaluated-order threshold |
| **Delivery & Customer Experience** | Delivery trends, delivery volumes, review behavior, satisfaction, and delivery-status comparisons |

The Power BI files are available under [`powerbi/`](powerbi/), with [`ecommerce_data_intelligence.pbip`](powerbi/ecommerce_data_intelligence.pbip) as the entry point.

## Phase 5 — Machine Learning

Phase 5 evaluates whether delivery delays can be ranked from information available at order creation without leaking future delivery outcomes. It implements:

- a supervised dataset with one row per eligible order;
- versioned feature contracts: nine strict V1 features and 19 conditional V2 enrichments;
- chronological splits with explicit label-maturity rules;
- scikit-learn preprocessing and model pipelines;
- temporal backtesting, calibration audits, drift diagnostics, and bounded Top-k policies;
- one final evaluation under a frozen protocol and irreversible holdout stop rule.

The frozen experimental candidate is `strict_v1_logistic_top10_v1`: a balanced `LogisticRegression` using contract `strict_v1.0.0`, nine features, uncalibrated scores, and a retrospective Top 10% monthly batch policy.

### Final experimental evaluation

| Metric | Result |
|---|---:|
| Holdout orders | 25,352 |
| Average Precision | 0.052363 |
| ROC-AUC | 0.561720 |
| Precision@10% | 6.5037% |
| Recall@10% | 14.7982% |
| Lift@10% | 1.4788 |

The experimental procedure is technically valid, but generalization is insufficient and temporally unstable. August 2018 produced a lift below 1. The scores are not calibrated probabilities, the monthly Top 10% policy is not a real-time rule, and the candidate is not ready for production. The final May–August 2018 holdout is permanently locked and cannot be reused for tuning or reevaluation.

See the [consolidated Phase 5 report](docs/PHASE_5_MACHINE_LEARNING.md) and the [documentation audit](docs/PHASE_5_DOCUMENTATION_AUDIT.md).

## Phase 6 — FastAPI Analytics and Historical ML Insights

Phase 6 now contains two deliberately separated, local, read-only publication scopes. Phase 6.3 reuses the validated PostgreSQL `analytics` views instead of rebuilding KPI logic in Python. Phase 6.4 publishes approved frozen evidence from the Phase 5 experiment without loading a trained model or accessing PostgreSQL from its ML path.

The modular backend uses FastAPI, Pydantic v2, SQLAlchemy 2.x Core, Psycopg 3, a bounded synchronous connection pool, explicit timeouts, centralized error contracts, restrictive CORS, and structured logging. The application lifespan initializes one database resource and one immutable, application-scoped ML insights service. The database engine is created lazily and disposed on shutdown; the frozen JSON resource is loaded and strictly validated once per lifespan rather than per request. A controlled snapshot failure isolates the four ML routes while preserving the validated Health and Analytics behavior.

### Backend API architecture

```mermaid
flowchart LR
    subgraph Analytics["Analytics API"]
        AR["Router"] --> AS["Service"] --> AP["Repository"] --> PG[("PostgreSQL analytics views")]
    end

    subgraph ML["Historical ML Insights API"]
        JSON["Frozen JSON resource"] --> Loader["Validated snapshot loader"]
        Loader --> Service["Immutable application-scoped service"]
        Service --> DI["FastAPI dependency"] --> Router["Router"]
    end
```

The Analytics API uses the dedicated `ecommerce_api_readonly` role, restricted to `CONNECT`, schema `USAGE`, and `SELECT` on exactly seven approved views. The ML path reads only `src/api/resources/phase_5_publication_v1.json`; it has no repository layer, database query, model deserialization, scoring function, or inference endpoint.

### Complete endpoint inventory

The versioned API exposes exactly 13 implemented `GET` operations:

| Scope | Endpoint | Purpose |
|---|---|---|
| Health | `GET /api/v1/health/live` | Process liveness without a PostgreSQL query |
| Health | `GET /api/v1/health/ready` | PostgreSQL readiness through a minimal `SELECT 1` |
| Analytics | `GET /api/v1/analytics/overview` | Global commercial, delivery, and satisfaction KPIs |
| Analytics | `GET /api/v1/analytics/sales/monthly` | Chronological monthly sales and order trends |
| Analytics | `GET /api/v1/analytics/categories` | Bounded, paginated all-time category performance |
| Analytics | `GET /api/v1/analytics/sellers` | Bounded, paginated all-time seller performance |
| Analytics | `GET /api/v1/analytics/delivery/monthly` | Monthly delivery outcomes by purchase month |
| Analytics | `GET /api/v1/analytics/reviews/monthly` | Monthly review and satisfaction indicators by review month |
| Analytics | `GET /api/v1/analytics/delivery-satisfaction` | All-time satisfaction split by delivery status |
| Historical ML Insights | `GET /api/v1/ml/metadata` | Frozen model identity, objective, nine-feature contract, populations, calibration state, and retrospective alert policy |
| Historical ML Insights | `GET /api/v1/ml/evaluation/summary` | Frozen aggregate historical evaluation and Top 10% results |
| Historical ML Insights | `GET /api/v1/ml/evaluation/monthly` | Frozen monthly aggregate results for May through August 2018 |
| Historical ML Insights | `GET /api/v1/ml/limitations` | Canonical governance decisions, warnings, limitations, and provenance |

Analytics date filters are optional and inclusive. Category and seller resources use bounded `limit` and non-negative `offset` parameters with allowlisted sort fields and directions. The ML routes accept no order-level inputs, filters, or request bodies.

Analytics and ML responses use typed `data` and `meta` envelopes, while Health uses its dedicated typed contracts. Centralized errors use a stable `error` envelope and a request identifier without exposing SQL, credentials, connection strings, or tracebacks. PostgreSQL `numeric` values are serialized as exact strings; Analytics percentages retain the SQL 0–100 scale, dates use ISO format, and SQL `NULL` remains JSON `null`. ML metrics are JSON numbers with ratios on the 0–1 scale.

### Historical ML evidence and governance

The frozen candidate remains `strict_v1_logistic_top10_v1`: a balanced `LogisticRegression` governed by the ordered nine-feature `strict_v1.0.0` contract. The API publishes its uncalibrated ranking-score evidence, frozen global and monthly metrics, retrospective monthly Top 10% policy, temporal generalization limits, warnings, and provenance. It does not publish reliable delay probabilities, individual predictions, real-time alerts, or operational recommendations.

The mandatory governance contract is unchanged:

- `experimental_evaluation = "GO"`;
- `generalization = "NO-GO"`;
- `production_readiness = "NO-GO"`;
- `holdout_locked = true`;
- `inference_enabled = false`;
- `operational_use_allowed = false`.

Technical API validation does not change these scientific conclusions. The final holdout remains permanently locked, and the API exposes only frozen aggregate evidence.

### Validation status

Phase 6.4 validation recorded the following distinct evidence; these are historical results and were not rerun for this README update:

- **303 offline API tests passed**, with 1 PostgreSQL opt-in test skipped in that offline execution;
- **1 PostgreSQL integration test passed** in a separate authorized execution;
- **13 live HTTP GET endpoints passed**;
- **7 representative SQL/API comparisons passed**;
- **6 negative HTTP checks passed**;
- the PostgreSQL effective-identity, read-only, role-membership, ACL, grant-option, and protected-schema isolation gate passed.

The earlier Phase 6.3 repository-level validation remains separate historical evidence: **114 passed, 1 skipped, and 4 subtests passed in 14.74 seconds**. It must not be combined with the Phase 6.4 offline suite as one pytest run.

Phase 6.4 is complete and published through documentation commit `d361544b9cce790571a58952bd94de56f24a1373` and Historical ML Insights API commit `6d4944f03b915cd93dc6e2b2a8c09f48b44e33c4`. Clean committed-tree reproduction, the minimal Python 3.12.10 API environment, and snapshot portability passed against Commit B: 303 offline API tests passed, one expected PostgreSQL integration test was skipped, and the separate historical PostgreSQL integration test had passed. No tests were rerun for this status-only documentation update. Public deployment has not been validated.

See the [Phase 6.3 Analytics API validation report](docs/PHASE_6_3_API_VALIDATION.md) and the [Phase 6.4 Historical ML Insights API report](docs/PHASE_6_4_ML_INSIGHTS_API.md).

## Phase 7 — React Application

The application opens at `/overview`. Routes load on demand. The browser validates API responses with Zod and caches each resource and parameter set separately. A failed refresh can leave the last successful data visible with a warning. A first request that fails has no cached values to display.

| Page | Route | What to inspect |
|---|---|---|
| Executive Overview | `/overview` | Five global indicators, monthly sales and the top ten categories by sales |
| Sales & Products | `/sales` | Item prices, freight, growth and order volumes, separate payments, category rankings by sales and items |
| Seller Analytics | `/sellers` | Top ten by sales, a summary of the leading seller and a server-sorted table with search within the loaded page |
| Delivery Analytics | `/delivery` | Purchase-month volumes, evaluated orders, delay and on-time rates, duration and signed differences from estimates |
| Customer Experience | `/customers` | Reviews by sentiment, satisfaction and average score by review month, plus a descriptive comparison by delivery status |
| Historical ML Insights | `/ml-insights` | Frozen experimental metrics, four monthly evaluations, metadata, warnings and limitations |
| System Status | `/system-status` | Separate API liveness and PostgreSQL readiness checks |

Month filters affect their own series. Global indicators and rankings keep their original scope. Delivery rates use evaluated orders. Satisfaction counts individual reviews. Combined rates use summed counts and remain unavailable when the denominator is zero. A negative delivery difference means an earlier arrival. Delivery groups support descriptive comparisons only.

Category and seller tables use server-side sorting and pagination. CSV exports cover loaded rows only and respect the current seller search. Formula-like text is protected during export. Charts include accessible data alternatives with full identifiers and exact values. The interface supports keyboard navigation, light and dark themes, and the system preference.

See the [Phase 7 report](docs/PHASE_7_FRONTEND.md) and [local acceptance evidence](docs/PHASE_7_8_LOCAL_ACCEPTANCE.md) in French.

## Key Business Metrics

| Metric | Validated value | Definition |
|---|---:|---|
| Total Orders | 99,441 | Number of orders in `dw.fact_orders`, reconciled with global and monthly analytics views |
| Total Sales | BRL 15,843,553.24 | Sum of item prices and freight; this is not presented as recognized accounting revenue |
| Average Order Value | Approximately BRL 160.58 | Total Sales divided by orders containing items |
| Active Sellers | 3,095 | Distinct sellers represented in the seller-performance data |
| Delay Rate | Approximately 6.77% | Delayed orders divided by evaluated orders |
| On-Time Delivery Rate | Approximately 93.23% | On-time orders divided by evaluated orders |
| Customer Satisfaction Rate | Approximately 77.07% | Reviews scored 4 or 5 divided by all individual reviews |

Payment value is tracked separately from Total Sales. The project preserves this distinction instead of forcing two different business concepts to reconcile to each other.

## Repository Structure

```text
.
├── config/                         # Centralized local paths
├── data/
│   ├── raw/                        # Local Olist CSV files; ignored by Git
│   ├── interim/                    # Generated Parquet datasets; ignored by Git
│   └── processed/                  # Generated analytical and ML data; ignored by Git
├── models/                         # Local ML artifacts and manifests; ignored by Git
├── docs/                           # Technical reports through Phase 7
├── frontend/                       # React application, contracts and browser tests
├── notebooks/                      # Data exploration notebook
├── powerbi/
│   ├── ecommerce_data_intelligence.pbip
│   ├── ecommerce_data_intelligence.Report/
│   └── ecommerce_data_intelligence.SemanticModel/
├── sql/
│   ├── analytics/                  # Seven analytics views
│   ├── provisioning/               # Dedicated read-only API role scripts
│   ├── staging/                    # Staging-table definitions
│   ├── validation/                 # Staging, warehouse, and analytics controls
│   ├── warehouse/                  # Dimensions, facts, and load scripts
│   └── 01_create_schemas.sql
├── src/
│   ├── api/                        # FastAPI configuration, routes, services, and repositories
│   ├── etl/                        # Extract, transform, pipeline, and load modules
│   ├── ml/                         # ML contracts, training, backtesting, and evaluation
│   └── audit_*.py                  # Focused data-quality audits
├── tests/
│   ├── api/                        # Offline API tests and opt-in PostgreSQL integration
│   └── ml/                         # Synthetic and protocol-focused ML tests
├── .env.example                    # Database-variable template without credentials
├── .gitignore
├── requirements-api.txt            # Pinned backend and API test dependencies
├── requirements.txt
└── README.md
```

## Getting Started

The data pipeline runs manually in the order shown below. Run commands from the repository root unless a step specifies another directory. If the warehouse and views are already validated, start at step 9 with an active Python environment and a clone of the published `main` branch.

### 1. Prerequisites

- Git
- Node.js 22.12 or later within 22.x and npm 11.x for the frontend
- Python 3.12
- PostgreSQL with the `psql` client
- Power BI Desktop on Windows for the BI project
- Access to the Olist dataset

### 2. Clone and create the Python environment

```powershell
git clone https://github.com/anasharouche/ecommerce-data-intelligence.git
cd ecommerce-data-intelligence
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```

### 3. Prepare the dataset

Download the nine CSV files from the [Olist dataset page](https://www.kaggle.com/datasets/olistbr/brazilian-ecommerce) and place them in:

```text
data/raw/olist/
```

The expected filenames are defined in [`config/paths.py`](config/paths.py). Raw and generated data are intentionally excluded from Git.

Inspect the source files, then run the ETL pipeline:

```powershell
python -m src.inspect_dataset
python -m src.etl.pipeline
python -m tests.test_etl_integration
```

### 4. Configure PostgreSQL

Create the `ecommerce_dw` database and the `ecommerce_user` role manually using your PostgreSQL administration workflow. The repository does not provision server-level roles or databases.

For ETL only, create a local environment file if one does not already exist. Preserve any existing settings and configure your own credentials:

```powershell
Copy-Item .env.example .env
```

Required variables are `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, and `DB_PASSWORD`. Never commit `.env`.

### 5. Create and load staging

```powershell
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/01_create_schemas.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/staging/01_create_staging_tables.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/staging/02_create_remaining_tables.sql"
python -m src.etl.load
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/validation/01_validate_staging.sql"
```

The Python loader refuses to load non-empty staging tables. Resetting or replacing existing database data is deliberately not automated by this repository.

### 6. Build and validate the warehouse

Run the scripts in numerical order:

```powershell
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/01_create_dimensions.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/02_load_dimensions.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/03_load_dim_date.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/04_create_facts.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/05_load_fact_orders.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/06_fix_delivery_delay.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/07_load_fact_order_items.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/08_load_fact_payments.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/warehouse/09_load_fact_reviews.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/validation/02_validate_warehouse.sql"
```

### 7. Create and validate the analytics layer

```powershell
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/analytics/01_create_global_kpis.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/analytics/02_create_monthly_sales.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/analytics/03_create_category_sales.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/analytics/04_create_seller_performance.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/analytics/05_create_delivery_performance.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/analytics/06_create_customer_satisfaction.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/analytics/07_create_delivery_satisfaction.sql"
psql -U ecommerce_user -h localhost -p 5432 -d ecommerce_dw -v ON_ERROR_STOP=1 -f "sql/validation/03_validate_analytics.sql"
```

### 8. Open Power BI

Open [`powerbi/ecommerce_data_intelligence.pbip`](powerbi/ecommerce_data_intelligence.pbip) in Power BI Desktop. The PostgreSQL database and seven analytics views must be available. Refresh the model, confirm the local connection settings, and validate all four pages and slicers.

### 9. Run the local read-only APIs

Install the dedicated API dependencies in the active virtual environment:

```powershell
python -m pip install -r requirements-api.txt
```

Configure `DATABASE_URL` only in the current shell for the dedicated `ecommerce_api_readonly` role, using secure local password input as documented in the Phase 6 reports. Never reuse the write-capable ETL account, persist or print an authenticated DSN, or commit credentials. Start the service on the loopback interface only:

```powershell
python -m uvicorn src.api.main:app --host 127.0.0.1 --port 8000
```

The OpenAPI documentation is available at `http://127.0.0.1:8000/docs`. Analytics requires the validated read-only PostgreSQL connection. Historical ML Insights uses the packaged frozen JSON resource and requires no dataset or trained model. Operational setup, secure session cleanup, security constraints, and validation evidence are documented in the [Phase 6.3 report](docs/PHASE_6_3_API_VALIDATION.md) and the [Phase 6.4 report](docs/PHASE_6_4_ML_INSIGHTS_API.md).

The minimal Python 3.12.10 API environment and clean-tree reproduction were validated for Phase 6.4 Commit B. Use `/api/v1/health/live` to check the API process and `/api/v1/health/ready` to check the configured PostgreSQL connection. A readiness HTTP 503 can coexist with an operational API and available historical ML aggregates.

### 10. Run the local frontend

Use Node.js 22.12 or later in the 22.x series and npm 11.x. The candidate was validated with Node.js 22.15.0 and npm 11.16.0. From the repository root, run these commands in a second PowerShell terminal:

```powershell
Set-Location frontend
npm ci
$env:VITE_API_BASE_URL = 'http://127.0.0.1:8000'
npm run dev
```

Open [the local interface](http://127.0.0.1:5173), [System Status](http://127.0.0.1:5173/system-status), or [Historical ML Insights](http://127.0.0.1:5173/ml-insights). `VITE_API_BASE_URL` is a browser-visible origin and must contain no credentials. Restart Vite after changing it. The API's default CORS allowlist permits `http://127.0.0.1:5173` and `http://localhost:5173`. If CORS is explicitly configured, check that it includes the exact origin shown in the browser.

For the five Analytics pages, use the read-only PostgreSQL connection described above. Historical ML Insights reads frozen results through four GET endpoints, under `/api/v1/ml`. Its Top 10% results are retrospective monthly simulations. Ranking scores are uncalibrated. The holdout remains locked, inference and operational use are disabled, and both Generalization and Production Readiness remain NO-GO.

If the UI reports that the API is unreachable, check the FastAPI terminal and the liveness URL. If only readiness fails, verify the local read-only connection securely. If either configured port is occupied, identify the listener before restarting the intended process. Stop each server with Ctrl+C in its own terminal. Clear the temporary frontend setting with `Remove-Item Env:VITE_API_BASE_URL -ErrorAction SilentlyContinue`. In the API terminal, clear the temporary connection and integration-test variables using the [Phase 6.4 cleanup procedure](docs/PHASE_6_4_ML_INSIGHTS_API.md#17-utilisation-locale).

### 11. Validate the local frontend

Run the following from `frontend/`. The local release candidate was validated in an isolated copy with the lockfile and the current frontend working files, including tests. The command sequence verifies the contract, static checks, application tests, and build.

```powershell
npm run contracts:check
npm run typecheck
npm run lint
npm run format:check
npm run test
npm run build
```

The candidate run passed 193 Vitest tests in 21 files and produced a local build in `frontend/dist/`. This test suite uses synthetic API responses. The real Historical ML Insights browser validation is tracked separately from the build and unit tests. Browser tests using test fixtures were validated in Phase 7.7.E with `npm run e2e`.

## Testing & Validation

### Python and ETL

The `tests/` directory contains executable assertion-based modules rather than an automated CI test job. The validated transformation modules can be run individually:

```powershell
python -m tests.test_transform_orders
python -m tests.test_transform_order_items
python -m tests.test_transform_order_payments
python -m tests.test_transform_order_reviews
python -m tests.test_transform_products
python -m tests.test_transform_customers_sellers
python -m tests.test_geolocation_zip
python -m tests.test_etl_integration
```

These controls cover row conservation, schemas, keys, relationships, timestamps, monetary values, review multiplicity, geolocation, and generated Parquet files.

### PostgreSQL and SQL analytics

The versioned SQL validation suites cover:

- staging volumes and source preservation;
- business-key uniqueness and foreign-key integrity;
- warehouse row counts and orphan detection;
- item, freight, payment, and review reconciliations;
- delivery-delay consistency;
- 12 reconciliations between analytics views and warehouse facts.

The project documentation records the analytics checks as passing. The repository contains the validation queries, but not timestamped execution logs.

### Power BI

Static checks confirmed four report pages, 48 unique visual identifiers, valid JSON definitions, six DAX measures, compatible field references, full-value numeric formatting, and no artificial relationships between the seven aggregated views.

The four dashboards were also opened and functionally validated by the project user in Power BI Desktop. This desktop validation is manual and is not part of CI/CD.

### Machine Learning

The `tests/ml/` suite covers feature contracts, target construction, temporal splits, leakage guards, preprocessing, calibration monotonicity, Top-k budgets, manifest integrity, protocol immutability, and final-evaluation stop rules. The Phase 5 reports record 47 successful ML tests at final evaluation time.

The generated Parquet datasets and frozen model artifacts are intentionally excluded from Git. A clean clone therefore contains the implementation and synthetic tests but not every local artifact required by the full historical reproduction. Reproduction must follow the documented phase protocols and must never reopen the final holdout.

### FastAPI APIs

The `tests/api/` suite covers application construction, configuration validation, engine lifecycle, health checks, CORS, normalized errors, exact decimal serialization, query boundaries, pagination, allowlisted sorting, service contracts, repository SQL, and secret-safe failure behavior. Standard tests use injected fakes and do not require PostgreSQL.

PostgreSQL integration is explicitly opt-in. The validated Phase 6.3 run recorded **114 passed, 1 skipped, and 4 subtests passed in 14.74 seconds**. Its opt-in `SELECT 1` test and nine live HTTP endpoints were validated separately with the dedicated read-only role. Seven API resources were compared with samples from their authoritative SQL views, while seven initial negative requests confirmed validation and error behavior.

After the Historical ML Insights integration, the Phase 6.4 offline API suite recorded **303 passed**, **1 PostgreSQL integration test skipped**, **0 failed**, and **0 pytest warnings**. The opt-in PostgreSQL test then recorded **1 passed** in a separate execution. Live validation covered all **13 GET endpoints**, **7 representative SQL/API comparisons**, **6 negative HTTP checks**, and the PostgreSQL identity and ACL gate. These results come from distinct recorded executions; they were not combined into one 304-test pytest run and were not rerun during the documentation update.

### React application

Phase 7.7.E passed 193 Vitest tests and 30 Chromium tests with synthetic responses. Phase 7.8.B separately verified the isolated build and 193 Vitest tests. Real browser checks covered all seven Analytics operations in Phase 7.6 and all four historical ML operations in Phase 7.8.B, including recovery after a real API outage. The latter campaign verified 56 successful ML responses. The browser checks included keyboard navigation, Axe, small screens and 200% text sizing. They do not establish WCAG certification or cross-browser coverage.

To run the fixture-based browser suite, use `npm run e2e` from `frontend/` with the matching Playwright Chromium browser available. Keep these results separate from live API acceptance.

### Security and delivery limits

The local acceptance review confirmed loopback-only PostgreSQL listeners and authenticated read-only access to the seven approved views. The dedicated role retains the accepted local temporary-object privilege through `PUBLIC`. Configuration errors are sanitized to avoid exposing input values. Keep secrets out of browser configuration, logs and version control.

Phase 7.8.B tested an isolated copy that included 20 then-uncommitted frontend paths. Phase 7.9 verified a clean Git archive of the source release `1a5e2e9` (372 files, including 131 frontend files). All 193 Vitest tests passed in each of three complete runs (serial, two workers and default), and all 30 Chromium tests passed. The shared chart chunk exceeded the indicative 500 kB build threshold (554.75 kB minified, 187.20 kB gzip). External network exposure, CORS and error correlation, recovery procedures and monitoring require a separate review before any public deployment decision.

## Current Status & Roadmap

| Phase | Status | Main outcome |
|---|---|---|
| Phase 1 — Data Exploration & Data Quality | Completed | Source profiling, keys, anomalies, and data-quality decisions |
| Phase 2 — ETL & Data Processing | Completed | Ten validated Parquet datasets |
| Phase 3 — PostgreSQL Data Warehouse | Completed | Controlled staging and a four-fact dimensional constellation |
| Phase 4 — SQL Analytics & Business Intelligence | Completed | Seven analytics views, six DAX measures, and four validated dashboards |
| Phase 5 — Delivery Delay Prediction | Completed — Experimental | Leakage-aware datasets, temporal backtesting, and a locked final evaluation |
| Phase 6.1 — Backend Architecture | Completed | Approved modular, read-only backend design and security boundaries |
| Phase 6.2 — Backend Foundation | Completed | FastAPI factory, configuration, lifecycle, health, errors, CORS, logging, and bounded database pool |
| Phase 6.3 — Analytics API | Completed, validated, and published | Nine read-only Health and Analytics endpoints backed by seven validated views |
| Phase 6.4 — Historical ML Insights API | Completed, validated, and published | Four read-only endpoints publishing a frozen historical JSON snapshot without inference |
| Phase 7 — React Dashboard | Validated locally and published on GitHub | Five Analytics pages, System Status, and Historical ML Insights |
| Phase 8 — Orchestration & Monitoring | Planned | Data orchestration, quality controls, and drift monitoring |

Phase 5 completed a historical experiment. Its final decisions are **Experimental Evaluation — GO**, **Generalization — NO-GO**, and **Production Readiness — NO-GO**. The Historical ML Insights API and its React page display frozen aggregate evidence only. Inference and operational ML use are prohibited. PostgreSQL analytics and Power BI remain complementary analytical interfaces. Orchestration and monitoring remain future capabilities.

## Project Documentation

- [Phase 1 — Data Exploration & Data Quality](docs/PHASE_1_DATA_EXPLORATION.md)
- [Phase 2 — ETL & Data Processing](docs/PHASE_2_DATA_CLEANING_ETL.md)
- [Phase 3 — PostgreSQL Data Warehouse](docs/PHASE_3_DATA_WAREHOUSE.md)
- [Phase 4 — SQL Analytics & Business Intelligence](docs/PHASE_4_SQL_ANALYTICS_BI.md)
- [Phase 5 — Machine Learning](docs/PHASE_5_MACHINE_LEARNING.md)
- [Phase 5 — Documentation Audit](docs/PHASE_5_DOCUMENTATION_AUDIT.md)
- [Phase 6.1 — Backend Architecture](docs/PHASE_6_1_BACKEND_ARCHITECTURE.md)
- [Phase 6.2 — FastAPI Backend Foundation](docs/PHASE_6_2_BACKEND_FOUNDATION.md)
- [Phase 6.2.1 — PostgreSQL Read-Only Audit](docs/PHASE_6_2_1_POSTGRES_READONLY_AUDIT.md)
- [Phase 6.2.1 — PostgreSQL Read-Only Provisioning Plan](docs/PHASE_6_2_1_POSTGRES_PROVISIONING_PLAN.md)
- [Phase 6.2.1 — PostgreSQL Live Audit](docs/PHASE_6_2_1_POSTGRES_LIVE_AUDIT.md)
- [Phase 6.3 — Analytics API Validation](docs/PHASE_6_3_API_VALIDATION.md)
- [Phase 6.4 — Historical ML Insights API](docs/PHASE_6_4_ML_INSIGHTS_API.md)
- [Phase 7 — Frontend Overview (French)](docs/PHASE_7_FRONTEND.md)
- [Phase 7.4 — Application Foundation (French)](docs/PHASE_7_4_FRONTEND_FOUNDATION.md)
- [Phase 7.5 — API Integration (French)](docs/PHASE_7_5_API_INTEGRATION.md)
- [Phase 7.6 — Analytics Dashboards (French)](docs/PHASE_7_6_ANALYTICS_DASHBOARDS.md)
- [Phase 7.7 — Historical ML Insights (French)](docs/PHASE_7_7_ML_INSIGHTS.md)
- [Phase 7.8 — Local Acceptance (French)](docs/PHASE_7_8_LOCAL_ACCEPTANCE.md)
- [Phase 7.8 — Architecture, API Contracts, and ML Governance (French)](docs/PHASE_7_8_ARCHITECTURE_API_GOUVERNANCE.md)
- [Phase 7.8 — Local Operations and Handover Guide (French)](docs/PHASE_7_8_GUIDE_EXPLOITATION_LOCALE.md)

## Maintaining This README

This document is organized by independently maintainable project phases. After each future phase:

1. update the phase table and roadmap status;
2. add only technologies that are present in the repository;
3. document the phase inputs, outputs, validated results, and limitations;
4. update the architecture only when the implemented data flow changes;
5. link the new technical report and versioned deliverables;
6. keep planned capabilities clearly separated from completed work.

## Conclusion

This project demonstrates an end-to-end path from raw operational data to governed analytical products. It combines source-data investigation, maintainable Python transformations, Parquet persistence, transactional PostgreSQL loading, dimensional modeling, SQL reconciliation, semantic-model design, DAX, interactive Power BI reporting, a typed read-only Analytics API, and a separate Historical ML Insights API.

Its central design principle is traceability: each KPI can be followed from an API response or dashboard measure through an analytics view and warehouse fact back to documented source-data and ETL rules, while each published ML result can be traced through a frozen JSON snapshot, versioned contract, temporal protocol, artifact manifest, and explicit decision. The local React application brings these sources together while keeping analytics and historical evaluation separate. Future orchestration and monitoring work must preserve the prohibition on operational use of the Phase 5 candidate.
