# Phase 7.7 — Consultation des résultats ML historiques

La page `/ml-insights` présente l’évaluation expérimentale de `strict_v1_logistic_top10_v1`. Les chiffres proviennent de la [publication historique de la Phase 6.4](PHASE_6_4_ML_INSIGHTS_API.md). Aucun calcul sur le holdout ne fait partie de la consultation.

## Table des matières

- [1. Ressources et présentation](#1-ressources-et-présentation)
- [2. Variation mensuelle](#2-variation-mensuelle)
- [3. Gouvernance et disponibilité](#3-gouvernance-et-disponibilité)
- [4. Validation progressive](#4-validation-progressive)

## 1. Ressources et présentation

| GET | Lecture dans Historical ML Insights |
| --- | --- |
| `/api/v1/ml/metadata` | Identité du candidat, protocole, variables et populations documentées |
| `/api/v1/ml/evaluation/summary` | Effectifs, prévalence, classement, calibration et simulation Top 10 % |
| `/api/v1/ml/evaluation/monthly` | Quatre mois dans l’ordre contractuel, tableau détaillé et graphiques |
| `/api/v1/ml/limitations` | Limites et avertissements publiés |

Sur les 25 352 commandes de l’évaluation finale historique, la précision moyenne (Average Precision) vaut 0,052363 et l’aire sous la courbe ROC 0,561720. La page affiche aussi le score de Brier, la perte logarithmique et l’erreur de calibration attendue. Les scores ne sont pas des probabilités fiables.

La simulation choisissait rétrospectivement les commandes les mieux classées de chaque lot mensuel. Le résumé distingue sélection, vrais positifs, faux positifs et faux négatifs. La précision à 10 % vaut 6,5037 %, le rappel 14,7982 % et le lift 1,4788. Les proportions sont converties de 0–1 en pourcentages une seule fois. Le lift est un multiplicateur.

## 2. Variation mensuelle

Extrait des valeurs publiées, sans réévaluation. La prévalence figure ici sous forme de proportion brute.

| Mois | Commandes | Retards | Prévalence | Sélection | Vrais positifs | Lift à 10 % |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Mai 2018 | 6 749 | 443 | 0,065639 | 675 | 75 | 1,692751 |
| Juin 2018 | 6 096 | 71 | 0,011647 | 610 | 26 | 3,659571 |
| Juillet 2018 | 6 156 | 208 | 0,033788 | 616 | 35 | 1,681600 |
| Août 2018 | 6 351 | 393 | 0,061880 | 636 | 29 | 0,736869 |

Les deux graphiques suivent la prévalence et le lift. Un lift inférieur à 1 en août indique une fréquence des retards plus faible dans la sélection que dans le mois entier. La variabilité interdit de transposer ces résultats à une période future. Le [tableau accessible](../frontend/src/features/ml-insights/MlMonthlyEvaluations.tsx) complète ces six mesures par Average Precision, ROC AUC, Brier, ECE, précision et rappel à 10 %. Une fenêtre non publiée reste indisponible.

## 3. Gouvernance et disponibilité

Les [six décisions permanentes](PHASE_7_8_ARCHITECTURE_API_GOUVERNANCE.md#gouvernance-des-résultats-historiques) restent visibles même hors connexion. Seule l’évaluation expérimentale est GO. Généralisation et aptitude à la production restent NO-GO. Le holdout final reste verrouillé. Aucune inférence, alerte, intervention automatisée ou réutilisation pour ajustement n’est autorisée.

Chaque ressource a sa clé et sa commande de rafraîchissement. Le cache en mémoire reste frais 24 h sans interrogation périodique. Un chargement initial, une erreur sans données et un échec avec anciennes données valides sont distingués par bloc. Un corps vide ou une réponse mensuelle incomplète échoue à la validation. Aucune ligne artificielle ne remplace un mois absent.

## 4. Validation progressive

Le contrôle ciblé 7.7.B a couvert 83 cas et la suite Vitest finale de ce jalon en compte 175. Les régressions avec réponses synthétiques ont ensuite validé respectivement 183 tests Vitest et 28 Chromium en C, 188 et 28 en D, puis 193 et 30 en E. Ces nombres décrivent des états successifs. Les essais de panne et de reprise sur le vrai serveur relèvent de la [recette 7.8.B](PHASE_7_8_LOCAL_ACCEPTANCE.md#1-candidat-et-recette-réelle).
