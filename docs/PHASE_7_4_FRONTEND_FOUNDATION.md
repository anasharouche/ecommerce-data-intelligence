# Phase 7.4 — Socle de l’interface

Le [socle de la Phase 7](PHASE_7_FRONTEND.md) fournit un cadre commun aux pages et sépare la navigation du chargement des données.

## Table des matières

- [1. Construction et identité visuelle](#1-construction-et-identité-visuelle)
- [2. Structure et navigation](#2-structure-et-navigation)
- [3. Erreurs et validation](#3-erreurs-et-validation)

## 1. Construction et identité visuelle

La [configuration Vite](../frontend/vite.config.ts) associe les extensions React et Tailwind CSS et résout `@` vers `src`. Les serveurs de développement et de prévisualisation écoutent sur `127.0.0.1`, respectivement sur les ports stricts 5173 et 4173. Une origine de prévisualisation différente doit être autorisée explicitement par la politique CORS du serveur.

Les [variables CSS](../frontend/src/index.css) définissent des couleurs par usage pour le fond, le texte, les panneaux, les bordures et le focus. Le [fournisseur de thème](../frontend/src/app/theme/ThemeProvider.tsx) applique le choix clair, sombre ou système. La préférence persiste entre les visites. En mode système, l’interface suit la préférence du navigateur.

## 2. Structure et navigation

[AppShell](../frontend/src/app/layout/AppShell.tsx) réunit la navigation latérale, la barre supérieure et le contenu de la route active. Les primitives d’interface sont distinctes des composants de domaine. La réduction du panneau de bureau libère de la largeur pour les tableaux. Les libellés longs sont adaptés aux largeurs intermédiaires.

Jusqu’à 48 rem, le panneau permanent laisse place à un tiroir modal. Vérifier au clavier le lien d’évitement vers le contenu, le focus visible, l’ouverture du menu, la navigation par tabulation, la fermeture par Échap et le retour au déclencheur. La disposition limite le débordement horizontal et respecte la préférence de réduction des animations.

## 3. Erreurs et validation

Une URL inconnue affiche la page dédiée. Le [gestionnaire de route](../frontend/src/app/RouteErrorPage.tsx) et la [barrière racine](../frontend/src/components/RootErrorBoundary.tsx) encadrent les échecs de rendu. Les erreurs HTTP restent traitées au niveau de la ressource concernée selon [7.5](PHASE_7_5_API_INTEGRATION.md).

Le jalon 7.4.9 a validé 23 tests Vitest et 13 tests Chromium. La [suite de navigation actuelle](../frontend/e2e/foundation.spec.ts) a ensuite évolué avec les pages connectées. Elle couvre les liens directs, l’historique, le tiroir, les préférences de thème, le clavier, Axe, les débordements et les commandes essentielles à 200 % de taille de texte.
