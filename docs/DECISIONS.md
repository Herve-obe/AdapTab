# Décisions prises pendant le développement

Une ligne par décision non couverte par `docs/SPEC.md` (règle 12.2).

- Branche de travail `dev/v1`, pull request vers `main` à la fin (consigne d'Hervé).
- TypeScript 6.0.3 et non 7.x : c'est la dernière version acceptée par `typescript-eslint` 8.75 (dépendance de pair).
- `@playwright/test` fixé à 1.63.0 : c'est la version dont le navigateur Chromium est préinstallé dans l'environnement de développement.
- Ordre des étapes 2 et 3 : la consigne d'Hervé interdit toute interface avant que les tests du moteur passent. L'étape 2 livre donc d'abord l'outillage (Vite, lint, tests, palette, PWA, CI) ; la coquille à quatre onglets est écrite juste après l'étape 3.
