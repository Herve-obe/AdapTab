# AdapTab

**Jouez à votre façon. / Play your way.**

<img src="brand/logo-light.svg" alt="AdapTab" width="320">

AdapTab est une application web installable qui réécrit les tablatures de guitare et de basse pour
une main de manche privée d'un ou plusieurs doigts. Elle fonctionne hors ligne, sans compte, sans
télémétrie : les fichiers restent sur l'appareil.

*AdapTab is an installable web application that rewrites guitar and bass tablature for a fretting
hand missing one or more fingers. It works offline, with no account and no telemetry: files stay on
the device. [English version below](#english).*

## Ce que fait l'application

| Onglet | Rôle |
| --- | --- |
| Adapter | Importe une tablature (Guitar Pro 3 à 8, MusicXML, MIDI, Capella, alphaTex, tablature texte, grille d'accords), calcule un doigté jouable avec le profil de main, marque chaque changement, lit le résultat et l'exporte (Guitar Pro, alphaTex, MIDI, texte, impression). Une note touchée propose ses autres placements, que l'on peut verrouiller. On choisit la tablature affichée : originale, adaptée avec ses doigtés et ses changements, ou adaptée seule, sans aucune marque. Elle s'ajuste à l'écran (taille réglable, plein écran avec suivi de la lecture). Les derniers fichiers restent disponibles sur l'appareil |
| Accordeur | Accordeur guitare et basse au micro ou par une entrée de carte son (méthode de McLeod), accordages fournis et accordage personnalisé, choix du canal d'une interface multicanale |
| Accords | Dictionnaire d'accords calculé pour le profil : positions jouables, de la plus facile à la plus difficile, favoris, enchaînement de deux accords avec son coût |
| Réglages | Profil de main, langue (français, anglais), thème, diapason, conseils, à propos |

La spécification complète est dans [`docs/SPEC.md`](docs/SPEC.md). Les décisions prises pendant la
construction sont dans [`docs/DECISIONS.md`](docs/DECISIONS.md), les réglages du moteur dans
[`docs/engine-tuning.md`](docs/engine-tuning.md), et l'état de livraison dans
[`docs/RELEASE-CHECK.md`](docs/RELEASE-CHECK.md).

## Lancer en local

Prérequis : Node 22 ou plus récent.

```bash
npm ci
```

```bash
npm run dev
```

Puis ouvrir http://localhost:5173. Pour essayer la version de production, avec le fonctionnement
hors ligne :

```bash
npm run build
```

```bash
npm run preview
```

Puis ouvrir http://localhost:4173.

## Commandes

| Commande | Rôle |
| --- | --- |
| `npm run lint` | ESLint, dont l'isolement du moteur |
| `npm run typecheck` | TypeScript strict |
| `npm run test:engine` | Tests du moteur d'adaptation |
| `npm run test:formats` | Tests des formats d'import et d'export |
| `npm run test:audio` | Tests de l'accordeur |
| `npm run test:coverage` | Couverture de `src/engine` (seuil : 85 % de lignes) |
| `npm run test:e2e` | Parcours Playwright sur la version construite |
| `npm run budget` | Budget de 250 000 octets compressés de JavaScript hors alphaTab |
| `npm run icons` | Régénère `public/icons/` depuis `brand/icon.svg` |

## Architecture

Quatre couches : `src/ui` (React, Zustand), `src/formats` (adaptateur alphaTab, analyseurs de
texte), `src/engine` (moteur pur et déterministe : plus court chemin contraint sur des formes de
main), `src/audio` (accordeur, corde pincée). Le calcul tourne dans un Web Worker.

## Diffusion

- **Application web installable** : `.github/workflows/deploy.yml` publie `dist/` sur GitHub Pages à
  chaque poussée sur `main` (régler Pages sur « GitHub Actions » dans les paramètres du dépôt).
- **Installeurs Tauri** : préparés dans [`src-tauri/`](src-tauri/README.md), non compilés à ce jour.

## Limites

Le modèle de main est une heuristique à régler avec de vrais guitaristes. L'application ne donne
aucun avis médical. Voir la section 13.3 de la spécification.

## Licence

GPL-3.0-or-later, voir [`LICENSE`](LICENSE). AdapTab utilise notamment
[alphaTab](https://alphatab.net) (MPL-2.0) et [pitchy](https://github.com/ianprime0509/pitchy) (MIT) ;
la liste complète est dans la page À propos de l'application. La compatibilité de la GPL avec la
licence MPL-2.0 d'alphaTab reste à confirmer par un juriste (section 13.2).

---

## English

AdapTab adapts guitar and bass tablature to a fretting hand that cannot use one or more fingers.

| Tab | Purpose |
| --- | --- |
| Adapt | Imports a tablature (Guitar Pro 3 to 8, MusicXML, MIDI, Capella, alphaTex, text tablature, chord sheet), computes a fingering playable with the hand profile, marks every change, plays the result and exports it (Guitar Pro, alphaTex, MIDI, text, print). A touched note offers its other placements, which can be locked. The tablature shown is chosen: original, adapted with its fingerings and changes, or adapted only, without any mark. It fits the screen (adjustable size, full screen view that follows the playback). The last files stay available on the device |
| Tuner | Guitar and bass tuner from the microphone or an audio interface input (McLeod method), supplied tunings and a custom tuning, channel choice for a multichannel interface |
| Chords | Chord dictionary computed for the profile: playable positions, easiest first, favourites, change between two chords with its cost |
| Settings | Hand profile, language (French, English), theme, concert pitch, advice, about |

### Run locally

Requires Node 22 or later.

```bash
npm ci
```

```bash
npm run dev
```

Then open http://localhost:5173. For the production build, with offline support, run
`npm run build`, then `npm run preview`, and open http://localhost:4173.

### Tests

`npm run test:engine`, `npm run test:formats`, `npm run test:audio` and `npm run test:e2e`. The
delivery status is in [`docs/RELEASE-CHECK.md`](docs/RELEASE-CHECK.md) (in French).

### Licence

GPL-3.0-or-later. No tablature is hosted or distributed: the application processes, on the device,
the files the user owns.
