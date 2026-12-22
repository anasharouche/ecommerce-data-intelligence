# Phase 7.6 — Tableaux de bord Analytics

Les cinq pages de la [Phase 7](PHASE_7_FRONTEND.md) interrogent les ressources [Analytics](PHASE_7_5_API_INTEGRATION.md#2-treize-opérations-get). Les chemins courts ci-dessous sont relatifs à `/api/v1/analytics`.

## Table des matières

- [1. Synthèse et ventes](#1-synthèse-et-ventes)
- [2. Vendeurs et tableaux détaillés](#2-vendeurs-et-tableaux-détaillés)
- [3. Livraison et expérience client](#3-livraison-et-expérience-client)
- [4. Restitution et recette](#4-restitution-et-recette)

## 1. Synthèse et ventes

**Executive Overview** utilise trois groupes indépendants. `/overview` fournit les ventes, les commandes, le panier moyen, le taux de retard et la satisfaction ainsi que les résumés de livraison et d’avis. Le filtre de mois d’achat agit uniquement sur `/sales/monthly`. Le classement des dix catégories par ventes via `/categories` reste global.

Les [définitions métier](PHASE_4_SQL_ANALYTICS_BI.md) donnent comme repères historiques 15 843 553,24 BRL de ventes, 99 441 commandes et un panier moyen de 160,58 BRL. Les ventes additionnent prix des articles et fret. Elles ne constituent pas une mesure de revenu comptable reconnu. Le panier moyen utilise uniquement les commandes avec articles.

**Sales & Products** sépare les paiements des ventes globales et détaille produits et fret. Les graphiques mensuels montrent ventes, composition, croissance `sales_growth_pct` et volumes. Commandes totales, avec articles et livrées se recouvrent et sont juxtaposées. Les deux classements globaux de dix catégories utilisent séparément `total_sales` et `items_sold`. Le tableau possède sa propre requête.

## 2. Vendeurs et tableaux détaillés

**Seller Analytics** demande à `/sellers` les dix premiers vendeurs par `total_sales` décroissant. La synthèse décrit uniquement le premier. Une commande pouvant concerner plusieurs vendeurs, additionner leurs volumes ne donne pas le nombre de commandes distinctes. Aucun effectif total de vendeurs ni découpage géographique n’est extrapolé.

Le tri des tableaux catégories et vendeurs est exécuté par le serveur via `sort_by` et `sort_order`. Les [champs autorisés](PHASE_7_8_ARCHITECTURE_API_GOUVERNANCE.md#contrats-et-ressources-http) varient par ressource. Les pages avancent par `limit` et `offset` sans total fourni. Une page vide après une page pleine autorise le retour en arrière. Le tri du détail préserve les classements.

La recherche par identifiant vendeur filtre uniquement la page chargée. Le [CSV](../frontend/src/lib/csv.ts) exporte les lignes visibles de cette page ou la page chargée de catégories, sans requête exhaustive. Les cellules contenant guillemets, séparateurs ou retours à la ligne sont échappées. La protection neutralise les préfixes de formule après espaces ou caractères de contrôle tout en conservant les nombres signés validés.

## 3. Livraison et expérience client

**Delivery Analytics** conserve les commandes totales, livrées, retardées, le taux de retard et la durée moyenne de `/overview`. Sur `/delivery/monthly`, le mois d’achat limite les séries. Les volumes totaux, livrés et évalués se recouvrent. Seules les commandes retardées et ponctuelles partitionnent les évaluées. Le statut inconnu reste séparé. La durée moyenne et l’écart moyen à la date estimée sont exprimés en jours. Un écart négatif traduit une avance.

**Customer Experience** conserve le nombre d’avis, la note moyenne et la satisfaction de `/overview`. Le mois d’avis limite uniquement `/reviews/monthly`. Les avis et les commandes évaluées par les clients sont deux comptages distincts. Les avis positifs, neutres et négatifs sont additifs. La note moyenne et la satisfaction ont leurs propres tendances. `/delivery-satisfaction` compare globalement les groupes en retard, ponctuels et inconnus par volumes, satisfaction, insatisfaction et note moyenne. Cette association descriptive ne démontre aucune causalité.

| Taux sur les mois retenus | Numérateur cumulé | Dénominateur cumulé | Repère historique global |
| --- | --- | --- | --- |
| Retard | Commandes en retard | Commandes évaluées pour la livraison | 6,77 % |
| Ponctualité | Commandes ponctuelles | Commandes évaluées pour la livraison | 93,23 % |
| Satisfaction | Avis notés 4 ou 5 | Ensemble des avis | 77,07 % |

Chaque taux filtré vaut 100 fois le rapport des sommes. Un dénominateur nul rend le taux indisponible. Les taux mensuels ne sont jamais moyennés. Le repère de ponctualité provient de la couche analytique historique. La page ne fabrique aucun indicateur global supplémentaire.

## 4. Restitution et recette

Les décimaux contractuels restent des chaînes pour les valeurs exactes. Le tracé utilise des nombres, les infobulles et alternatives accessibles reprennent les données sources. Un zéro reste visible, une valeur nulle crée une lacune. Chaque groupe distingue chargement, résultat vide, indisponibilité et données antérieures après échec.

À 360 px, les corrections E1.R1 adaptent les identifiants vendeurs sur l’axe, la densité des graduations monétaires et l’espace entre légende et axe de Monthly Orders. Les identifiants complets restent lisibles dans le tableau et les alternatives. La recette réelle E1 couvre sept ressources. La reprise mobile réelle a validé 9 cas et 30 réponses.

| Jalon | Vitest | Chromium |
| --- | ---: | ---: |
| Composants partagés B | 137 | 13 |
| Synthèse et ventes C | 146 | 15 |
| Cinq pages D | 165 | 21 |
| Après corrections E2 | 168 | 24 |

E2 a contrôlé sur la construction de production le chargement du seul module de page demandé avec le code graphique partagé. Le poids de ce dernier reste une [limite de livraison](PHASE_7_8_LOCAL_ACCEPTANCE.md).
