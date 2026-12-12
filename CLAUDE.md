# AdapTab : règles du projet

AdapTab est une application web installable (PWA) qui adapte les tablatures de guitare et de
basse pour une main de manche privée d'un ou plusieurs doigts. La spécification complète est
dans `docs/SPEC.md` : elle fait foi. Ce fichier en est le résumé opérationnel.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run dev` | Serveur de développement Vite (http://localhost:5173) |
| `npm run build` | Compilation TypeScript stricte puis construction de production dans `dist/` |
| `npm run preview` | Sert `dist/` (http://localhost:4173) |
| `npm run lint` | ESLint, dont la règle d'isolement du moteur |
| `npm run typecheck` | `tsc -b`, zéro erreur attendu |
| `npm run test:engine` | Tests du moteur (Vitest, Node) |
| `npm run test:formats` | Tests des formats (Vitest, Node) |
| `npm run test:audio` | Tests de l'accordeur (Vitest, Node) |
| `npm run test:coverage` | Couverture de `src/engine` (seuil 85 % de lignes) |
| `npm run test:e2e` | Parcours Playwright (construit et sert `dist/`) |
| `npm run icons` | Régénère `public/icons/` depuis `brand/icon.svg` |
| `npm run budget` | Vérifie le budget de 250 000 octets compressés de JavaScript hors alphaTab |

## Architecture (section 9)

Quatre couches qui ne se connaissent que dans un sens : interface, formats, moteur, audio.

- `src/engine` : TypeScript pur, déterministe, sans DOM, sans alphaTab, sans React. Il n'importe
  que ses propres fichiers (règle ESLint `no-restricted-imports` et `no-restricted-globals`).
  Aucun `any`. Tous les poids et seuils sont dans `src/engine/weights.ts`.
- `src/formats` : adaptateur alphaTab, analyseurs de tablature texte et de grilles d'accords.
- `src/audio` : accordeur (pitchy, méthode de McLeod) et corde pincée (Karplus-Strong).
- `src/workers/engine.worker.ts` : adaptation et dictionnaire hors du fil principal, messages
  typés (identifiant de requête, progression, résultat, erreur).
- `src/ui` : React, CSS avec variables, état global Zustand. Pas de bibliothèque de composants.

## Règles (sections 9.2 et 12.2)

- alphaTab est importé dynamiquement à la première ouverture de l'onglet Adapter ; sa banque de
  sons n'est chargée qu'à la première lecture audio.
- Aucun appel réseau à l'exécution hors fichiers statiques de l'application. Polices embarquées
  (`@fontsource`). Politique de sécurité de contenu limitée à l'origine.
- Navigation sans bibliothèque : `#adapt`, `#tuner`, `#chords`, `#settings`.
- Aucune chaîne visible dans un composant : tout passe par `src/i18n` (français et anglais,
  créés ensemble). Vouvoiement, phrases courtes, pas de point d'exclamation, pas d'émoji.
- Tout accès au stockage est protégé par un try/catch et retombe sur les valeurs par défaut.
- Une erreur de lecture ou de calcul affiche un message clair et ne perd jamais le fichier.
- Les fichiers de `brand/` sont l'identité validée : ne pas les redessiner.
- Ne rien ajouter hors spécification : ni compte, ni télémétrie, ni service en ligne.

## Conventions

- Noms de fichiers, de types et de fonctions en anglais. TypeScript strict.
- Commits conventionnels en anglais, un commit par unité de travail cohérente.
- Ne jamais désactiver un test ni abaisser un seuil. Un seuil non atteint est signalé dans
  `docs/RELEASE-CHECK.md` avec sa mesure et sa cause.
- Toute décision non couverte par la spécification est consignée en une ligne dans
  `docs/DECISIONS.md`. Tout ajustement de poids du moteur est consigné dans
  `docs/engine-tuning.md`.
- Avant d'appeler une bibliothèque, lire ses types installés dans `node_modules`.
- Convention de cordes du moteur : corde 1 = la plus aiguë. alphaTab numérote à l'inverse dans
  son modèle ; la conversion vit dans `src/formats/alphatab-adapter.ts` et est verrouillée par
  un test.
