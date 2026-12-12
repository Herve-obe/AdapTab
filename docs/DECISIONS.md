# Décisions prises pendant le développement

Une ligne par décision non couverte par `docs/SPEC.md` (règle 12.2).

- Branche de travail `dev/v1`, pull request vers `main` à la fin (consigne d'Hervé).
- TypeScript 6.0.3 et non 7.x : c'est la dernière version acceptée par `typescript-eslint` 8.75 (dépendance de pair).
- `@playwright/test` fixé à 1.63.0 : c'est la version dont le navigateur Chromium est préinstallé dans l'environnement de développement.
