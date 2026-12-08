# Phase 6.4 — API d'informations ML historiques

## 1. Résumé exécutif

La Phase 6.4 ajoute au backend FastAPI existant une API locale et en lecture seule d'informations ML historiques. Elle publie les preuves agrégées, approuvées et figées de l'expérimentation de la Phase 5 sur les retards de livraison. Elle ne charge aucun modèle entraîné, ne calcule aucun score, ne prédit aucune commande individuelle et ne déclenche aucune action opérationnelle.

Le candidat historique n'a pas satisfait aux critères requis de généralisation et de préparation à la production. L'API expose donc un instantané de publication versionné plutôt qu'une interface de service de modèle. L'architecture locale obtenue préserve la décision scientifique de la Phase 5 tout en rendant ses métadonnées, agrégats d'évaluation, limites, avertissements et éléments de provenance disponibles au moyen de contrats HTTP typés.

Décisions techniques finales :

| Domaine de décision | État |
|---|---|
| API Analytics locale | **GO** |
| API locale d'informations ML historiques | **GO** |
| Validation technique de la Phase 6.4 | **PASS** |
| Évaluation expérimentale historique | **GO** |
| Généralisation ML | **NO-GO** |
| Préparation du ML à la production | **NO-GO** |
| Inférence ML | **DÉSACTIVÉE** |
| Utilisation opérationnelle du ML | **INTERDITE** |
| Déploiement public du backend | **NON VALIDÉ** |

Ces décisions autorisent uniquement la publication historique locale. Elles n'autorisent ni déploiement public, ni service de modèle, ni décision automatisée, ni réutilisation du holdout final verrouillé.

## 2. Périmètre et objectifs exclus

### 2.1 Périmètre implémenté

La Phase 6.4 implémente :

- un instantané JSON empaqueté et versionné des résultats approuvés de la Phase 5 ;
- des contrats Pydantic stricts et immuables pour l'instantané et les réponses publiques ;
- une résolution portable de l'instantané avec `importlib.resources` ;
- un chargement et une validation de l'instantané par cycle de vie FastAPI ;
- un `MLInsightsService` immuable à l'échelle de l'application ;
- une injection de dépendances FastAPI avec un état d'indisponibilité contrôlé ;
- quatre routes `GET` en lecture seule et sans corps ;
- des tests hors ligne d'architecture, de schéma, de service, de dépendance, de route et de cycle de vie ;
- une validation HTTP et PostgreSQL locale réelle sans inférence ML.

### 2.2 Objectifs explicitement exclus

L'implémentation ne fournit pas :

- de service ou de désérialisation de modèle ;
- d'inférence en ligne ou par lots ;
- de prédiction de commande individuelle ;
- de calcul de score en temps réel ;
- d'estimation de probabilité ;
- de décision d'alerte opérationnelle ;
- de réentraînement, d'ajustement des variables, des seuils ou de recalibrage ;
- de réutilisation du holdout final ;
- de dépôt de données ML ou d'accès ML à la base de données ;
- de préparation au déploiement public.

Le score du candidat est un score historique de classement non calibré. Il ne doit jamais être présenté comme une probabilité fiable de retard.

## 3. Sources de référence et limites des preuves

L'instantané de publication est [`src/api/resources/phase_5_publication_v1.json`](../src/api/resources/phase_5_publication_v1.json). Ses sources de référence déclarées sont :

- [`docs/PHASE_5_MACHINE_LEARNING.md`](PHASE_5_MACHINE_LEARNING.md);
- [`docs/PHASE_5_5_FINAL_HOLDOUT_EVALUATION.md`](PHASE_5_5_FINAL_HOLDOUT_EVALUATION.md);
- `src/ml/contract.py`, referenced for the historical feature contract only.

L'API n'importe ni n'exécute `src.ml` à l'exécution. Elle n'inspecte pas le répertoire local `models/`, ne lit aucun jeu de données, n'accède pas au holdout final et ne recalcule aucune métrique.

Les preuves de ce document sont réparties en quatre catégories :

1. **Preuves actuelles du code source :** implémentation, instantané, contrats et tests présents dans l'arbre de travail.
2. **Preuves automatisées historiques :** exécutions pytest antérieures consignées pendant la Phase 6.4.5.
3. **Preuves réelles historiques :** contrôles Uvicorn, HTTP, PostgreSQL, ACL et SQL/API antérieurs.
4. **Preuves de publication en attente :** vérification depuis une extraction propre et dans un environnement minimal, possible uniquement après un commit local de publication autorisé.

Les résultats historiques des tests et contrôles réels sont documentés, sans être réexécutés par cette phase documentaire.

## 4. Instantané figé de publication historique

### 4.1 Identité de publication

| Champ | Valeur figée |
|---|---|
| `snapshot_schema_version` | `1.0.0` |
| `api_version` | `v1` |
| `model.version` | `strict_v1_logistic_top10_v1` |
| `model.algorithm` | `LogisticRegression` |
| `model.configuration.class_weight` | `balanced` |
| `model.configuration.random_state` | `42` |
| `model.score_type` | `uncalibrated_raw_ranking_score` |
| `feature_contract.version` | `strict_v1.0.0` |
| `feature_contract.grain` | `one_order` |
| `prediction_objective.target` | `is_delayed` |
| `prediction_objective.task_type` | `binary_classification_for_risk_ranking` |
| `prediction_objective.intended_prediction_time` | `order_creation` |

La classe positive est `1` : une commande livrée après la date calendaire estimée de livraison. La classe négative est `0` : une commande livrée au plus tard à la date calendaire estimée de livraison.

### 4.2 Contrat ordonné des variables

L'instantané exige exactement neuf variables dans l'ordre suivant.

| # | `name` | `dtype` | `source_description` | `transformation` | `theoretical_availability` | `operational_availability_validated` | `nullable` | `missing_value_policy` |
|---:|---|---|---|---|---|---:|---:|---|
| 1 | `purchase_hour` | `int8` | Horodatage d'achat de la commande. | Heure dans le temps local de la source, de 0 à 23. | `available_at_order_creation` | `false` | `false` | Rejeter un horodatage d'achat invalide. |
| 2 | `purchase_day_of_week` | `int8` | Horodatage d'achat de la commande. | Du lundi=0 au dimanche=6. | `available_at_order_creation` | `false` | `false` | Rejeter un horodatage d'achat invalide. |
| 3 | `purchase_month` | `int8` | Horodatage d'achat de la commande. | Mois calendaire de 1 à 12. | `available_at_order_creation` | `false` | `false` | Rejeter un horodatage d'achat invalide. |
| 4 | `purchase_quarter` | `int8` | Horodatage d'achat de la commande. | Trimestre calendaire de 1 à 4. | `available_at_order_creation` | `false` | `false` | Rejeter un horodatage d'achat invalide. |
| 5 | `purchase_is_weekend` | `bool` | Horodatage d'achat de la commande. | Vrai le samedi ou le dimanche. | `available_at_order_creation` | `false` | `false` | Rejeter un horodatage d'achat invalide. |
| 6 | `customer_state` | `string` | État de l'adresse de livraison du client. | Code d'État à deux lettres en majuscules. | `available_at_order_creation` | `false` | `false` | Rejeter un État manquant. |
| 7 | `customer_latitude` | `Float64` | Centroïde du préfixe de code postal de livraison du client. | Conserver le centroïde uniquement lorsque les deux coordonnées et l'indicateur de qualité GPS sont valides. | `deterministic_shipping_zip_prefix_lookup` | `false` | `true` | Conserver la valeur nulle et utiliser `customer_has_gps` ; ne pas imputer pendant la construction des variables. |
| 8 | `customer_longitude` | `Float64` | Centroïde du préfixe de code postal de livraison du client. | Conserver le centroïde uniquement lorsque les deux coordonnées et l'indicateur de qualité GPS sont valides. | `deterministic_shipping_zip_prefix_lookup` | `false` | `true` | Conserver la valeur nulle et utiliser `customer_has_gps` ; ne pas imputer pendant la construction des variables. |
| 9 | `customer_has_gps` | `bool` | Disponibilité de la géolocalisation du préfixe de code postal de livraison du client. | Vrai uniquement lorsque l'indicateur de qualité et les deux coordonnées sont valides. | `deterministic_shipping_zip_prefix_lookup` | `false` | `false` | Toujours renseigné. |

L'instantané indique explicitement que la disponibilité opérationnelle des variables n'a pas été validée.

### 4.3 Populations historiques

| Population | Total des commandes | En retard | À temps | Exclues |
|---|---:|---:|---:|---:|
| Supervisée, uniquement livrée et évaluable | 96,470 | 6,534 | 89,936 | 2,971 |
| Population finale d'entraînement | 47,794 | 2,387 | — | — |
| Population finale d'évaluation | 25,352 | 1,115 | 24,237 | — |

La population finale d'entraînement utilise à la fois une date limite d'achat et une date limite de label excluant `2018-02-01`. Sa règle de maturité du label exige que l'achat et le label de livraison aient été observés avant cette limite.

L'évaluation finale couvre la période de `2018-05-01` à `2018-09-01` exclu, soit de mai à août 2018. La population supervisée contient uniquement les commandes finalement livrées et évaluables, ce qui crée un biais de sélection documenté.

### 4.4 Calibration historique et politique d'alerte

La calibration est figée comme suit :

```text
status = uncalibrated_raw
score_interpretation = ranking_score_only_not_a_reliable_probability
```

La politique d'alerte consignée est `monthly_top_10_percent` :

- fraction de capacité : `0.10` ;
- périmètre : `retrospective_complete_monthly_batch` ;
- nombre de sélections : `ceil(batch_size * 0.10)` ;
- ordre des scores : décroissant ;
- départage : `order_id_ascending` ;
- décisions sur une commande unique : non prises en charge ;
- utilisation en temps réel : non prise en charge.

Cette politique est une simulation rétrospective sur des lots mensuels complets. Ce n'est pas une règle d'alerte en ligne.

## 5. Métriques historiques figées

### 5.1 Évaluation globale

| Métrique | Valeur figée |
|---|---:|
| Commandes d'évaluation | 25,352 |
| Commandes en retard | 1,115 |
| Commandes à temps | 24,237 |
| Prévalence | 0.043981 |
| Précision moyenne | 0.052363 |
| ROC AUC | 0.561720 |
| Score de Brier | 0.184457 |
| Perte logarithmique | 0.556274 |
| ECE | 0.360628 |

Les diagnostics de calibration ne doivent pas servir à affirmer que les scores historiques sont des probabilités. La combinaison d'une faible précision moyenne, d'une ROC AUC proche d'un classement aléatoire et d'une erreur de calibration élevée ne justifie pas une prédiction opérationnelle.

### 5.2 Résultat rétrospectif Top 10%

| Métrique | Valeur figée |
|---|---:|
| Alertes | 2,537 |
| Taux d'alerte | 0.100071 |
| Vrais positifs | 165 |
| Faux positifs | 2,372 |
| Faux négatifs | 950 |
| Précision | 0.065037 |
| Rappel | 0.147982 |
| Lift | 1.478771 |

Le résultat global concatène les sélections réalisées indépendamment au sein de chaque mois historique complet. Il ne s'agit pas d'un seuil global unique et il ne peut pas être appliqué à une commande isolée.

### 5.3 Évaluation mensuelle

| Mois | Commandes | Retards | Prévalence | AP | ROC AUC | Brier | ECE | Alertes | VP | Précision | Rappel | Lift |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 2018-05 | 6,749 | 443 | 0.065639 | 0.088622 | 0.547960 | 0.155639 | 0.292858 | 675 | 75 | 0.111111 | 0.169300 | 1.692751 |
| 2018-06 | 6,096 | 71 | 0.011647 | 0.034320 | 0.730855 | 0.171621 | 0.385928 | 610 | 26 | 0.042623 | 0.366197 | 3.659571 |
| 2018-07 | 6,156 | 208 | 0.033788 | 0.062679 | 0.590563 | 0.191479 | 0.383559 | 616 | 35 | 0.056818 | 0.168269 | 1.681600 |
| 2018-08 | 6,351 | 393 | 0.061880 | 0.059729 | 0.519629 | 0.220594 | 0.386132 | 636 | 29 | 0.045597 | 0.073791 | 0.736869 |

La performance varie sensiblement sur les quatre mois. Le lift d'août est inférieur à `1`, ce qui signifie que son Top 10% sélectionné contenait proportionnellement moins de commandes en retard que la population complète d'août. Cette instabilité observée étaye la décision historique de généralisation `NO-GO`.

Ces valeurs sont publiées exactement telles qu'elles ont été figées. L'API ne les recalcule pas.

## 6. Architecture

```mermaid
flowchart LR
    Client[Local API consumer]

    subgraph Analytics[Analytics publication path]
        PG[(PostgreSQL ecommerce_dw)]
        AR[SQLAlchemy AnalyticsRepository]
        AS[AnalyticsService]
        ARoute[Analytics router]
        PG --> AR --> AS --> ARoute
    end

    subgraph ML[Historical ML publication path]
        JSON[Packaged frozen JSON]
        Schema[Strict Pydantic validation]
        Life[Lifespan initialization]
        State[Immutable app-scoped MLInsightsService]
        Dep[FastAPI dependency]
        MRoute[ML Insights router]
        JSON --> Schema --> Life --> State --> Dep --> MRoute
    end

    ARoute --> Client
    MRoute --> Client
```

Analytics interroge les vues PostgreSQL réelles avec SQLAlchemy Core. Le composant d'informations ML historiques lit une fois un instantané statique empaqueté au démarrage de l'application. Il n'existe aucun dépôt de données ML, car aucune donnée ML n'est interrogée au moment des requêtes et aucune abstraction de persistance n'est nécessaire.

### 6.1 Responsabilités des fichiers

| Fichier | Responsabilité |
|---|---|
| [`src/api/resources/__init__.py`](../src/api/resources/__init__.py) | Rend le répertoire de ressources importable comme paquet |
| [`src/api/resources/phase_5_publication_v1.json`](../src/api/resources/phase_5_publication_v1.json) | Charge utile de publication figée et versionnée |
| [`src/api/schemas/ml.py`](../src/api/schemas/ml.py) | Contrats stricts de l'instantané et des réponses, avec invariants entre champs |
| [`src/api/services/ml.py`](../src/api/services/ml.py) | Chargeur portable de ressource et projections de réponse immuables |
| [`src/api/dependencies/ml.py`](../src/api/dependencies/ml.py) | Résout le service depuis l'état actuel de l'application FastAPI |
| [`src/api/routers/ml.py`](../src/api/routers/ml.py) | Quatre gestionnaires de routes légers et en lecture seule |
| [`src/api/main.py`](../src/api/main.py) | Chargement pendant le cycle de vie, isolation des défaillances, nettoyage et enregistrement du routeur |

## 7. Validation stricte de l'instantané

Tous les modèles de l'instantané dérivent d'une base stricte et immuable configurée avec :

```python
ConfigDict(extra="forbid", frozen=True, strict=True)
```

Le schéma impose :

- tous les champs obligatoires et les versions exactes prises en charge ;
- le rejet des champs inattendus ;
- des types scalaires stricts et le rejet des chaînes numériques ;
- le rejet explicite des booléens lorsque des entiers ou métriques sont requis ;
- uniquement des métriques finies ;
- des décomptes non négatifs et des ratios `0–1` bornés ;
- des modèles Pydantic immuables et des collections internes fondées sur des tuples ;
- le contrat ordonné exact de neuf variables ;
- la sémantique exacte de la cible et des classes ;
- les identités de décompte des populations ;
- les limites temporelles d'entraînement et d'évaluation ;
- les résultats mensuels ordonnés de mai à août ;
- l'égalité entre les agrégats mensuels et globaux des populations ;
- l'égalité entre les agrégats mensuels et globaux des alertes ;
- la cohérence de la prévalence, de la précision, du rappel, du taux d'alerte et des décomptes de confusion ;
- la cohérence du lift global et mensuel à six décimales ;
- les six invariants de gouvernance ;
- l'ensemble ordonné exact des neuf avertissements canoniques ;
- des codes de limitation uniques et l'interdiction obligatoire de réutiliser le holdout ;
- des chemins de provenance relatifs au dépôt et des empreintes correctement formées.

### 7.1 Correction de cohérence du lift

Une révision intermédiaire de la validation imposait les domaines du lift, sans démontrer complètement que chaque lift positif correspondait à ses décomptes sous-jacents. La correction contrôlée a ajouté une validation arithmétique explicite utilisant les vrais positifs, le total des commandes, les alertes et les commandes en retard, avec une tolérance de six décimales. Les tests couvrent les incohérences globales et mensuelles, les dénominateurs nuls, un lift nul valide et les valeurs immédiatement à l'intérieur et à l'extérieur de la tolérance.

La correction a eu lieu avant la finalisation du chargeur et de l'intégration API. Elle n'a ni recalculé ni modifié les métriques historiques figées.

### 7.2 Validation structurelle et authenticité

La validation Pydantic établit la cohérence structurelle et arithmétique avec le contrat de publication approuvé. Elle ne prouve pas indépendamment l'authenticité historique. L'instantané contient des empreintes documentaires de provenance, mais le chargeur à l'exécution ne localise ni ne calcule l'empreinte du candidat historique ou des artefacts du protocole. Ces empreintes ne constituent donc pas une détection, à l'exécution, d'une altération de l'instantané JSON lui-même.

La revue du dépôt, l'intégrité Git et la vérification de publication restent des contrôles distincts.

## 8. Chargeur, service et cycle de vie

Le chargeur résout `src.api.resources` avec `importlib.resources.files()` et lit `phase_5_publication_v1.json` sous forme d'octets UTF-8. La résolution a été normalisée sur le nom de paquet pleinement qualifié pendant la Phase 6.4.4.6, ce qui rend la ressource indépendante du répertoire de travail courant.

Comportement du cycle de vie :

1. `create_app()` construit une application sûre à importer.
2. Le cycle de vie crée la ressource de base de données configurée et l'affecte à `app.state`.
3. `database.start()` initialise le moteur SQLAlchemy paresseux.
4. L'instantané est résolu, lu et strictement validé une seule fois.
5. Un `MLInsightsService` immuable est affecté à `app.state.ml_insights_service`.
6. Les requêtes récupèrent ce même service à l'échelle de l'application par injection de dépendances.
7. Les requêtes projettent des données en mémoire déjà validées ; elles ne relisent pas le fichier.
8. L'arrêt efface la référence du service et libère la ressource de base de données.

Il n'existe aucun chargement de l'instantané à l'import, aucune lecture de ressource à chaque requête, aucun service global mutable, aucune nouvelle tentative automatique et aucune publication de repli.

Une erreur `MLSnapshotLoadError` attendue produit un mode ML dégradé : Health et Analytics peuvent rester disponibles, tandis que les points de terminaison ML renvoient le contrat `503` contrôlé. Les erreurs de programmation inattendues restent visibles et déclenchent le nettoyage de la base après la réussite de `database.start()`.

Limite connue du cycle de vie : `database.start()` précède actuellement le bloc `try/finally` qui l'entoure. Si `database.start()` lui-même lève une exception après une allocation partielle, l'application ne garantit pas la libération de cette allocation. Les tests caractérisent le comportement historique en cas d'échec, mais ne peuvent garantir la sûreté pour chaque pilote ou primitive d'allocation possible.

## 9. Contrats de l'API d'informations ML

Toutes les réponses ML utilisent une enveloppe `data` et `meta`. Les métadonnées communes comprennent :

- `historical: true`;
- `api_version: "v1"`;
- `snapshot_schema_version: "1.0.0"`;
- `ratio_scale: "0-1"`;
- `numeric_serialization: "number"`;
- l'objet de gouvernance complet ;
- les neuf avertissements ;
- la provenance historique.

Les dates utilisent le format ISO `YYYY-MM-DD`. Les périodes mensuelles utilisent `YYYY-MM` et sont renvoyées par ordre croissant.

### 9.1 `GET /api/v1/ml/metadata`

Modèle de réponse : `MLMetadataResponse`.

Publie l'identité du modèle, l'objectif de prédiction, le contrat des variables, les populations, la politique d'alerte rétrospective et l'état de calibration. Il n'expose ni coefficients du modèle, ni estimateur sérialisé, ni fonction de calcul de score, ni résultat au niveau d'une commande.

Extrait représentatif non exhaustif :

```json
{
  "data": {
    "model": {
      "version": "strict_v1_logistic_top10_v1",
      "algorithm": "LogisticRegression",
      "configuration": {
        "class_weight": "balanced",
        "random_state": 42
      },
      "score_type": "uncalibrated_raw_ranking_score"
    },
    "calibration": {
      "status": "uncalibrated_raw",
      "score_interpretation": "ranking_score_only_not_a_reliable_probability"
    }
  },
  "meta": {
    "historical": true,
    "api_version": "v1",
    "snapshot_schema_version": "1.0.0",
    "ratio_scale": "0-1",
    "numeric_serialization": "number"
  }
}
```

La réponse réelle contient également l'objectif de prédiction complet, le contrat des variables, les populations, la politique d'alerte, la gouvernance, les avertissements et la provenance.

### 9.2 `GET /api/v1/ml/evaluation/summary`

Modèle de réponse : `MLEvaluationSummaryResponse`.

Publie la période et la population d'évaluation, les métriques globales, les résultats rétrospectifs mensuels Top 10% concaténés et la définition figée de la politique.

Extrait représentatif non exhaustif :

```json
{
  "data": {
    "population": {
      "total_orders": 25352,
      "delayed_orders": 1115,
      "on_time_orders": 24237,
      "prevalence": 0.043981
    },
    "global_metrics": {
      "average_precision": 0.052363,
      "roc_auc": 0.56172,
      "brier_score": 0.184457,
      "log_loss": 0.556274,
      "ece": 0.360628
    },
    "top_10_percent": {
      "aggregation": "retrospective_monthly_selections_concatenated",
      "alerts": 2537,
      "true_positives": 165,
      "precision": 0.065037,
      "recall": 0.147982,
      "lift": 1.478771
    }
  }
}
```

### 9.3 `GET /api/v1/ml/evaluation/monthly`

Modèle de réponse : `MLMonthlyEvaluationResponse`.

Publie exactement quatre enregistrements agrégés mensuels par ordre croissant. Les métadonnées ajoutent `period_format: "YYYY-MM"` et `ordering: "ascending"`.

Extrait représentatif non exhaustif :

```json
{
  "data": [
    {
      "period": "2018-05",
      "total_orders": 6749,
      "delayed_orders": 443,
      "prevalence": 0.065639,
      "average_precision": 0.088622,
      "roc_auc": 0.54796,
      "brier_score": 0.155639,
      "ece": 0.292858,
      "top_10_percent": {
        "alerts": 675,
        "true_positives": 75,
        "precision": 0.111111,
        "recall": 0.1693,
        "lift": 1.692751
      }
    }
  ],
  "meta": {
    "period_format": "YYYY-MM",
    "ordering": "ascending"
  }
}
```

L'extrait contient l'un des quatre enregistrements obligatoires et uniquement les champs de métadonnées propres au niveau mensuel.

### 9.4 `GET /api/v1/ml/limitations`

Modèle de réponse : `MLLimitationsResponse`.

Publie toutes les limites scientifiques approuvées. Les interfaces doivent afficher clairement ces limites et les avertissements communs ; elles ne doivent pas les masquer derrière une interface orientée prédiction.

Extrait représentatif non exhaustif :

```json
{
  "data": {
    "limitations": [
      {
        "code": "WEAK_TEMPORAL_GENERALIZATION",
        "message": "Discrimination is weak and monthly performance is unstable, including a Top 10% lift below one in August 2018."
      },
      {
        "code": "HOLDOUT_REUSE_PROHIBITED",
        "message": "The final holdout is permanently locked and cannot be reused for model, feature, calibration, or policy decisions."
      }
    ]
  }
}
```

### 9.5 Codes d'état

| État | Signification |
|---:|---|
| `200` | Réponse historique figée renvoyée avec succès |
| `503` | Service ML validé indisponible pour le cycle de vie courant |
| `405` | Méthode HTTP mutative non prise en charge |
| `500` | Erreur interne de programmation inattendue |

Les quatre routes n'acceptent ni corps de requête ni variables au niveau d'une commande.

## 10. Inventaire complet des GET du backend

| Domaine | Point de terminaison | Modèle de réponse ou objectif |
|---|---|---|
| Santé | `/api/v1/health/live` | `LivenessResponse` ; disponibilité du processus sans PostgreSQL |
| Santé | `/api/v1/health/ready` | `ReadinessResponse` ; `SELECT 1` PostgreSQL minimal |
| Analytics | `/api/v1/analytics/overview` | `OverviewResponse` ; vue globale des KPI |
| Analytics | `/api/v1/analytics/sales/monthly` | `MonthlySalesResponse` |
| Analytics | `/api/v1/analytics/categories` | `CategorySalesResponse` |
| Analytics | `/api/v1/analytics/sellers` | `SellerPerformanceResponse` |
| Analytics | `/api/v1/analytics/delivery/monthly` | `DeliveryPerformanceResponse` |
| Analytics | `/api/v1/analytics/reviews/monthly` | `CustomerSatisfactionResponse` |
| Analytics | `/api/v1/analytics/delivery-satisfaction` | `DeliverySatisfactionResponse` |
| ML Insights | `/api/v1/ml/metadata` | `MLMetadataResponse` |
| ML Insights | `/api/v1/ml/evaluation/summary` | `MLEvaluationSummaryResponse` |
| ML Insights | `/api/v1/ml/evaluation/monthly` | `MLMonthlyEvaluationResponse` |
| ML Insights | `/api/v1/ml/limitations` | `MLLimitationsResponse` |

Analytics préserve la précision numérique PostgreSQL en sérialisant les décimales sous forme de chaînes et représente les pourcentages sur une échelle `0–100` : par exemple, `delay_rate = 6.77` et `satisfaction_rate = 77.07` signifient respectivement 6,77 % et 77,07 %. Les informations ML sérialisent les métriques sous forme de nombres JSON et les ratios sur une échelle `0–1`. Une interface ne doit ni appliquer la convention de pourcentage Analytics aux ratios ML ni analyser les valeurs monétaires Analytics exactes au moyen de nombres binaires à virgule flottante.

## 11. Gestion des erreurs et isolation des défaillances

Si aucun service validé n'existe dans l'état courant de l'application, la résolution des dépendances renvoie :

```json
{
  "error": {
    "code": "ML_INSIGHTS_UNAVAILABLE",
    "message": "ML insights are temporarily unavailable",
    "request_id": "<generated-request-id>"
  }
}
```

L'identifiant de requête ci-dessus est un espace réservé d'exemple. L'intergiciel réel génère un nouvel identifiant de corrélation pour chaque requête.

Les défaillances attendues du chargeur sont normalisées en `MLSnapshotLoadError` et journalisées comme un avertissement de démarrage sûr, sans exposer de chemin local, de contenu de l'instantané, de trace d'appels, d'information d'identification ou de DSN. Les défaillances attendues testées comprennent :

- une ressource manquante ;
- un paquet de ressources manquant ;
- un échec de permission ou de lecture ;
- un JSON mal formé ;
- un UTF-8 invalide ;
- une version de schéma ou d'API non prise en charge ;
- une gouvernance invalide ;
- un lift global ou mensuel incohérent.

Une défaillance contrôlée de l'initialisation ML laisse `ml_insights_service` indisponible. Les routes ML renvoient alors l'enveloppe `503` normalisée. Les tests démontrent que les sept contrats Analytics peuvent rester disponibles pendant une dégradation ML représentative et que les quatre routes ML peuvent rester disponibles lorsque la disponibilité de la base échoue après un démarrage réussi de l'application.

Cette indépendance suppose que l'application entre dans son cycle de vie de service. Si `database.start()` empêche le démarrage, ni Analytics ni le ML ne sont disponibles.

## 12. Limite de sécurité PostgreSQL

Le chemin de publication ML n'accède pas à PostgreSQL. PostgreSQL reste nécessaire au contrôle de disponibilité Health et aux ressources Analytics.

L'environnement local validé était :

| Paramètre | Valeur validée |
|---|---|
| Serveur PostgreSQL | 18.1 |
| `server_version_num` | `180001` |
| Base de données | `ecommerce_dw` |
| Rôle d'exécution | `ecommerce_api_readonly` |
| Pilote | `postgresql+psycopg` |
| Délai d'instruction | 5,000 ms |
| Délai de verrouillage | 2,000 ms |
| Délai de transaction inactive | 30,000 ms |
| Délai de connexion applicative | 5 secondes |

Le gate de sécurité réel a vérifié :

- `current_user` et `session_user` effectifs égaux à `ecommerce_api_readonly` ;
- transactions courante et par défaut en lecture seule ;
- aucun attribut de superutilisateur, de création de rôle, de création de base, de réplication ou de contournement RLS ;
- aucune appartenance de rôle inattendue ;
- `CONNECT` direct sur `ecommerce_dw` sans option d'octroi ;
- `USAGE` direct sur `analytics` sans option d'octroi ;
- `SELECT` direct sur exactement sept vues Analytics approuvées sans option d'octroi ;
- aucun accès inattendu à une relation, colonne, séquence, fonction, schéma ou propriété ;
- aucun accès effectif aux relations protégées de `dw` ou `staging`.

Le rôle hérite de `TEMPORARY` sur la base depuis `PUBLIC` de PostgreSQL. Cette exception a été explicitement acceptée pour le développement local afin d'éviter une modification globale des ACL susceptible d'affecter d'autres consommateurs. Elle reste une limite et ne constitue pas une preuve de durcissement pour un déploiement public.

L'audit des fichiers du dépôt et de la présente documentation n'a relevé aucune information d'identification ni aucun DSN authentifié stocké dans ce périmètre. Cette conclusion ne couvre pas les fichiers locaux ignorés, la mémoire des processus, les gestionnaires de secrets externes ni les autres emplacements de la machine qui n'ont pas été inspectés.

## 13. Preuves de validation automatisée

### 13.1 Régression hors ligne finale

```text
303 passed
1 skipped
0 failed
0 pytest warnings
exit code: 0
duration: 2.23 seconds
```

Le module intentionnellement ignoré correspondait au test d'intégration PostgreSQL réel à activation explicite.

| Groupe de tests | Cas réussis |
|---|---:|
| Tests API non-ML existants | 67 |
| Tests API propres au ML | 236 |
| Total hors ligne | 303 |

### 13.2 Intégration PostgreSQL réelle distincte

```text
1 passed in 0.15s
0 skipped
0 failed
exit code: 0
```

Les deux exécutions fournissent au total 304 cas automatisés réussis. Il s'agit d'un total cumulé sur deux exécutions distinctes, et non de la sortie d'une seule exécution pytest unifiée.

### 13.3 Couverture fonctionnelle

La suite de tests couvre :

- les champs, versions, types, bornes et identités entre champs stricts de l'instantané ;
- huit catégories approuvées de comportement invalide de l'instantané ;
- la cohérence des métriques globales et mensuelles ;
- les modèles, tuples et états de service immuables ;
- les projections de réponse exactes et la sérialisation déterministe ;
- l'absence de chargement de ressource à l'import ou à chaque requête ;
- l'absence de dépendance à un modèle, au ML historique, à une base ou au réseau dans la couche ML ;
- la portabilité des ressources du paquet entre répertoires de travail ;
- l'identité et l'isolation des dépendances à l'échelle de l'application ;
- quatre routes GET uniquement et leurs contrats OpenAPI ;
- les réponses normalisées d'indisponibilité du service ;
- les défaillances attendues et inattendues au démarrage ;
- les cycles de vie répétés sans état obsolète ;
- la préservation du comportement Health et Analytics dans les scénarios dégradés validés.

Les protections d'architecture couvrent certaines primitives de fichier, réseau, base de données, import et API. Elles ne prouvent pas l'absence de tout effet de bord possible du système d'exploitation et ne remplacent ni un bac à sable ni une évaluation de sécurité complète. Aucun pourcentage de couverture de lignes ou de branches n'est revendiqué.

## 14. Preuves de validation réelle

La validation réelle historique a établi :

- Uvicorn à l'écoute uniquement sur `127.0.0.1` ;
- 13 opérations OpenAPI `GET` ;
- points de terminaison Health : `2/2 PASS` ;
- points de terminaison Analytics : `7/7 PASS` ;
- points de terminaison ML Insights : `4/4 PASS` ;
- contrôles HTTP négatifs : `6/6 PASS` ;
- comparaisons SQL/API représentatives : `7/7 PASS` ;
- réponses ML répétées déterministes ;
- arrêt contrôlé du serveur achevé ;
- ressources de base de données libérées ;
- intégrité du dépôt préservée.

### 14.1 Comparaisons SQL/API représentatives

| Ressource API | Vue SQL | Valeurs représentatives validées | Résultat |
|---|---|---|---|
| Vue d'ensemble | `analytics.vw_global_kpis` | 99,441 commandes ; 15,843,553.24 ventes ; taux de retard 6.77 ; taux de satisfaction 77.07 | PASS |
| Ventes mensuelles | `analytics.vw_monthly_sales` | 2018-01 ; 7,269 commandes ; 1,107,301.89 ventes | PASS |
| Catégories | `analytics.vw_category_sales` | `health_beauty` ; 9,670 articles ; 1,441,248.07 ventes ; rang 1 | PASS |
| Vendeurs | `analytics.vw_seller_performance` | 1,132 commandes ; 249,640.70 ventes ; rang 1 | PASS |
| Livraison mensuelle | `analytics.vw_delivery_performance` | 2018-01 ; 7,269 commandes ; taux de retard 5.70 | PASS |
| Avis mensuels | `analytics.vw_customer_satisfaction` | 2018-01 ; 6,179 avis ; taux de satisfaction 76.11 | PASS |
| Satisfaction de livraison | `analytics.vw_delivery_satisfaction` | `delayed` ; 6,409 avis ; taux de satisfaction 26.71 | PASS |

Ces comparaisons vérifient des lignes et champs représentatifs avec des paramètres, filtres, tris, une précision décimale et une échelle de pourcentage concordants. Elles ne constituent pas une comparaison exhaustive de chaque ligne de la base.

### 14.2 Historique de récupération du gate SQL

Les premières tentatives directes du gate de sécurité SQL se sont terminées par une `OperationalError` SQLAlchemy assainie sans SQLSTATE. La cause exacte n'a pas été démontrée. Un diagnostic natif `psql` ultérieur a confirmé le service PostgreSQL Windows, la connectivité TCP IPv4 et IPv6, la réussite de l'authentification, l'identité effective, la base de données et les paramètres de lecture seule. Une première tentative manuelle de mot de passe a échoué et une seconde a réussi, mais cela ne prouve pas que chaque échec SQLAlchemy antérieur provenait de la saisie du mot de passe.

Le premier lancement du script temporaire de récupération a ensuite échoué avant l'accès à la base, car le script ne pouvait pas résoudre le paquet local `src` depuis le répertoire temporaire. Ce chemin d'import a été corrigé uniquement dans le script temporaire hors du dépôt. La récupération suivante a réussi : le test réel à activation explicite est passé, l'ensemble du gate d'identité et d'ACL est passé avant les requêtes métier et les sept comparaisons SQL/API sont passées. Les scripts et rapports temporaires ont ensuite été supprimés.

## 15. Gouvernance

L'API préserve exactement les six invariants obligatoires :

```text
experimental_evaluation = "GO"
generalization = "NO-GO"
production_readiness = "NO-GO"
holdout_locked = true
inference_enabled = false
operational_use_allowed = false
```

`experimental_evaluation = "GO"` signifie que la procédure d'évaluation historique consignée est techniquement interprétable et traçable. Ce n'est pas une approbation de la performance du modèle, de la généralisation, de la prédiction opérationnelle ou du déploiement en production.

### 15.1 Avertissements canoniques

| Code | Message canonique |
|---|---|
| `HISTORICAL_EXPERIMENT_ONLY` | This API exposes frozen historical experimental results only. |
| `EXPERIMENTAL_GO_SCOPE` | Experimental Evaluation GO means that the frozen evaluation procedure is technically interpretable; it is not approval of model performance, generalization, or production use. |
| `UNCALIBRATED_RAW_SCORES` | The recorded raw scores are uncalibrated ranking scores and must not be interpreted as reliable delay estimates. |
| `RETROSPECTIVE_MONTHLY_POLICY` | The recorded Top 10% policy was evaluated retrospectively on complete monthly batches and does not support single-order decisions. |
| `WEAK_TEMPORAL_GENERALIZATION` | Generalization was weak and temporally unstable; the final decision is NO-GO. |
| `DELIVERED_ORDER_SELECTION_BIAS` | The supervised population includes only orders that were ultimately delivered and evaluable. |
| `NO_OPERATIONAL_VALIDATION` | No business-cost, live-environment, or operational intervention validation was completed. |
| `NO_REAL_TIME_INFERENCE` | This API does not load a model and does not provide real-time or batch inference. |
| `NO_PRODUCTION_AUTHORIZATION` | The historical candidate is not authorized for production use, automated alerts, or operational decisions. |

### 15.2 Limites scientifiques publiées

| Code | Limite approuvée |
|---|---|
| `LIMITED_HISTORY` | The historical observation window is limited and the final evaluation contains only four monthly periods. |
| `VARIABLE_PREVALENCE` | Delay prevalence varies substantially across historical months. |
| `DELIVERED_ORDER_SELECTION_BIAS` | The supervised population includes only orders that were ultimately delivered and evaluable. |
| `LIMITED_FEATURE_SET` | The strict V1 feature contract is temporally defensible but contains limited predictive information. |
| `UNCALIBRATED_RAW_SCORES` | The recorded raw scores are not calibrated and must not be interpreted as reliable delay estimates. |
| `WEAK_TEMPORAL_GENERALIZATION` | Discrimination is weak and monthly performance is unstable, including a Top 10% lift below one in August 2018. |
| `RETROSPECTIVE_MONTHLY_POLICY` | The recorded Top 10% policy was evaluated retrospectively on complete monthly batches and cannot support a single-order decision. |
| `NO_OPERATIONAL_VALIDATION` | No business-cost, live-environment, or operational intervention validation was completed. |
| `HOLDOUT_REUSE_PROHIBITED` | The final holdout is permanently locked and cannot be reused for model, feature, calibration, or policy decisions. |

### 15.3 Provenance

| Champ | Valeur figée |
|---|---|
| `phase_5_source_commit` | `fc4ebdd9a72ab196987de4fa693b4f262773a7b6` |
| `candidate_sha256` | `92e0d37821dc16c16063d7600ed6ee4488642c50e2496e139482ac83b45a6e48` |
| `protocol_sha256` | `435bb744b9f8d2a409ca3889e2c44ec78ab995fb1689849643d20996998c8e22` |
| `hash_verification_scope` | Historical documented hashes only; no runtime artifact integrity verification is performed by this snapshot. |

Ces références documentent la chaîne de conservation historique. L'API à l'exécution n'accède pas aux artefacts historiques ignorés et ne les vérifie pas.

## 16. Limites techniques et de publication connues

### 16.1 Limites scientifiques

- Les données historiques couvrent une période limitée et seulement quatre mois d'évaluation finale.
- La population exclut les commandes qui n'ont finalement pas été livrées et évaluables.
- L'information des variables est limitée.
- La prévalence et la performance mensuelles varient sensiblement.
- Les scores ne sont pas calibrés et ne conviennent pas comme probabilités.
- Le lift Top 10% d'août est inférieur à une sélection aléatoire à capacité égale.
- La politique mensuelle rétrospective ne peut pas étayer des décisions en temps réel ou sur une commande unique.
- Il n'existe aucune validation d'intervention opérationnelle ou de coût métier.
- Le holdout final reste définitivement indisponible pour toute nouvelle sélection ou optimisation.

### 16.2 Limites techniques

- La provenance de l'instantané est documentaire, et non une authentification cryptographique à l'exécution.
- `database.start()` précède le bloc de nettoyage `try/finally` du cycle de vie.
- Le rôle PostgreSQL hérite du privilège local accepté `PUBLIC TEMPORARY`.
- Les protections à l'exécution testent certains mécanismes d'effets de bord, et non chaque primitive système.
- Le backend est validé pour une utilisation locale sur l'interface de bouclage uniquement, et non pour une exposition publique.

### 16.3 Limites de publication

- Un environnement API minimal Python 3.12.10 a été validé depuis l'arbre propre du commit `6d4944f03b915cd93dc6e2b2a8c09f48b44e33c4` : 303 tests API hors ligne ont réussi et le test d'intégration PostgreSQL à activation explicite a été ignoré comme prévu.
- La reproduction depuis une archive propre et la portabilité du snapshot ont été validées pour ce même commit, sans dépendance au dépôt de travail, à un fichier `.env`, aux jeux de données, aux modèles entraînés ou au holdout final.
- La documentation a été publiée par le commit `d361544b9cce790571a58952bd94de56f24a1373` et l'implémentation de la Phase 6.4 par le commit `6d4944f03b915cd93dc6e2b2a8c09f48b44e33c4`. Aucun test n'a été réexécuté pour la présente mise à jour de statut postérieure à cette validation.
- La sécurité du déploiement public, l'authentification, l'autorisation, la terminaison TLS, la limitation de débit, l'observabilité et les SLA opérationnels n'ont pas été validés.

## 17. Utilisation locale

Les commandes suivantes sont uniquement documentaires. Elles n'ont pas été exécutées pendant la création de la documentation.

### 17.1 Préparer l'environnement

```powershell
py -3.12 -m venv .venv
& .\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-api.txt
```

[`requirements-api.txt`](../requirements-api.txt) fixe la pile d'exécution :

- FastAPI, Uvicorn, Pydantic, `pydantic-settings`, SQLAlchemy et Psycopg 3 ;

ainsi que les outils de test :

- pytest et HTTPX.

L'installation n'a pas encore été vérifiée dans un environnement isolé neuf. Elle peut exiger un accès réseau et une autorisation distincte.

### 17.2 Configurer une connexion temporaire en lecture seule

Utiliser uniquement l'identité dédiée `ecommerce_api_readonly`. Ne pas réutiliser les informations d'identification ETL historiques `DB_*` et ne pas enregistrer le secret dans `.env` pour une session de validation ponctuelle.

```powershell
$securePassword = Read-Host `
  'PostgreSQL password for ecommerce_api_readonly' `
  -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)

try {
    $plainPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    $encodedPassword = [Uri]::EscapeDataString($plainPassword)
    $env:DATABASE_URL = (
        'postgresql+psycopg://ecommerce_api_readonly:' +
        $encodedPassword +
        '@localhost:5432/ecommerce_dw'
    )
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
    Remove-Variable plainPassword -ErrorAction SilentlyContinue
    Remove-Variable encodedPassword -ErrorAction SilentlyContinue
    Remove-Variable securePassword -ErrorAction SilentlyContinue
}
```

La commande construit le DSN uniquement dans le processus courant et ne l'affiche pas. La conception d'une gestion des secrets de production reste hors du périmètre validé.

### 17.3 Démarrer l'API locale

```powershell
python -m uvicorn src.api.main:app `
  --host 127.0.0.1 `
  --port 8000
```

Ressources locales :

- Interface Swagger : `http://127.0.0.1:8000/docs`
- OpenAPI : `http://127.0.0.1:8000/openapi.json`
- Activité : `http://127.0.0.1:8000/api/v1/health/live`
- Disponibilité : `http://127.0.0.1:8000/api/v1/health/ready`

Exemples de requêtes :

```powershell
Invoke-RestMethod `
  'http://127.0.0.1:8000/api/v1/ml/metadata'

Invoke-RestMethod `
  'http://127.0.0.1:8000/api/v1/ml/evaluation/summary'

Invoke-RestMethod `
  'http://127.0.0.1:8000/api/v1/ml/evaluation/monthly'

Invoke-RestMethod `
  'http://127.0.0.1:8000/api/v1/ml/limitations'
```

### 17.4 Exécuter les tests API hors ligne

```powershell
Remove-Item Env:RUN_POSTGRES_INTEGRATION_TESTS `
  -ErrorAction SilentlyContinue
$env:PYTHONDONTWRITEBYTECODE = '1'

python -m pytest tests/api -q -p no:cacheprovider
```

Le module d'intégration PostgreSQL réel doit être ignoré lors de l'exécution hors ligne.

### 17.5 Exécuter le test PostgreSQL distinct à activation explicite

Exécuter ce test uniquement après la configuration sécurisée de `DATABASE_URL` et l'autorisation explicite pour l'environnement PostgreSQL local.

```powershell
$env:RUN_POSTGRES_INTEGRATION_TESTS = 'true'

try {
    python -m pytest `
      tests/api/test_integration_postgres.py `
      -q `
      -p no:cacheprovider `
      --tb=short `
      -ra
}
finally {
    Remove-Item Env:RUN_POSTGRES_INTEGRATION_TESTS `
      -ErrorAction SilentlyContinue
}
```

### 17.6 Arrêter et nettoyer

Arrêter Uvicorn avec `Ctrl+C`, puis supprimer les valeurs propres à la session :

```powershell
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
Remove-Item Env:RUN_POSTGRES_INTEGRATION_TESTS `
  -ErrorAction SilentlyContinue
Remove-Item Env:PYTHONDONTWRITEBYTECODE `
  -ErrorAction SilentlyContinue
```

## 18. Contraintes d'intégration de l'interface

Une future interface React ou TypeScript pourra consommer les quatre routes d'informations ML comme ressources de rapport historique. Elle devra :

- étiqueter le contenu comme une preuve expérimentale historique figée ;
- convertir les ratios `0–1` en pourcentages d'affichage uniquement dans la couche de présentation ;
- préserver les valeurs de l'API pour les calculs et comparaisons ;
- représenter les résultats mensuels dans l'ordre croissant renvoyé ;
- afficher l'état complet de la gouvernance, les avertissements et les limites ;
- afficher explicitement le `NO-GO` de généralisation et de préparation à la production ;
- traiter `503 ML_INSIGHTS_UNAVAILABLE` indépendamment de l'état Analytics ;
- conserver le `request_id` de la réponse à des fins de diagnostic ;
- préserver la distinction entre les chaînes décimales Analytics et les ratios numériques ML.

L'interface ne doit pas fournir :

- de formulaires de prédiction ;
- de calcul de score sur une commande individuelle ;
- d'alertes ML en temps réel ;
- de décisions opérationnelles automatisées ;
- d'affirmations probabilistes ;
- de contrôles suggérant le réentraînement, la calibration du modèle ou la réutilisation du holdout.

## 19. Publication et reproductibilité

L'inventaire attendu de la future publication contient 16 fichiers :

- 14 fichiers d'implémentation et de test de la Phase 6.4 ;
- le présent fichier documentaire ;
- la mise à jour autorisée de `README.md`.

Les fichiers d'implémentation et de test sont :

```text
src/api/resources/__init__.py
src/api/resources/phase_5_publication_v1.json
src/api/schemas/ml.py
src/api/services/ml.py
src/api/dependencies/ml.py
src/api/routers/ml.py
src/api/main.py
tests/api/test_app.py
tests/api/test_ml_snapshot.py
tests/api/test_ml_services.py
tests/api/test_ml_dependencies.py
tests/api/test_ml_routes.py
tests/api/test_ml_integration.py
tests/api/test_ml_architecture.py
```

La modification locale Power BI sans rapport dans `powerbi/ecommerce_data_intelligence.Report/definition/pages/pages.json` doit rester hors de la future publication.

Après un commit local autorisé et avant tout push GitHub, un gate de publication distinct doit :

1. vérifier l'inventaire exact des fichiers du commit ;
2. créer une archive ou une extraction propre temporaire ;
3. confirmer la présence du JSON empaqueté ;
4. confirmer qu'aucun secret, jeu de données, modèle, holdout, cache ou modification Power BI locale n'est inclus ;
5. créer, lorsque cela est autorisé, un environnement API minimal isolé ;
6. installer uniquement les dépendances API approuvées et les outils de test identifiés ;
7. exécuter la suite API hors ligne avec l'activation PostgreSQL désactivée ;
8. vérifier la portabilité des ressources sans dépendances locales non suivies ;
9. supprimer les ressources de publication temporaires ;
10. autoriser la publication uniquement après la réussite de chaque contrôle de publication.

Ni la reproductibilité depuis une extraction propre ni la validation en environnement minimal ne sont actuellement achevées.

## 20. Verdict technique final

La Phase 6.4 est techniquement validée pour la publication locale et en lecture seule de preuves ML historiques figées.

Ce n'est pas une API ML opérationnelle et elle ne modifie pas les décisions scientifiques de la Phase 5.

| Élément de publication | État |
|---|---|
| Documentation technique en français | Terminée |
| Harmonisation documentaire globale | Terminée et validée |
| Commit documentaire | Terminé et publié : `d361544b9cce790571a58952bd94de56f24a1373` |
| Commit Historical ML Insights API | Terminé et publié : `6d4944f03b915cd93dc6e2b2a8c09f48b44e33c4` |
| Validation depuis une extraction propre | PASS sur le commit de l'API |
| Validation en environnement minimal | PASS avec Python 3.12.10 ; 303 tests réussis et 1 skip PostgreSQL attendu |
| Portabilité du snapshot | PASS |
| Publication GitHub | Terminée sur `main` |
| Déploiement public | Non validé |

La Phase 6.4 est terminée et publiée. Cette clôture concerne le backend local en lecture seule et ne constitue ni une validation du déploiement public ni une modification des décisions scientifiques de la Phase 5.
