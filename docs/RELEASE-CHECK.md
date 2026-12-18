# AdapTab : contrôle de livraison

Version 1.0.0, branche `dev/v1`, mesures du 12 décembre 2026.

Ce document donne le résultat mesuré de chaque seuil de la section 11.6 de `docs/SPEC.md`, puis la
liste de ce qui n'a pas été fait ou pas vérifié. Les mesures locales ont été prises dans un
conteneur Linux (Node 22.23.5, Chromium de Playwright 1.63.0). Les mesures « GitHub » viennent de
l'intégration continue du dépôt :
[exécution 49029734903](https://github.com/Herve-obe/AdapTab/actions/runs/49029734903), verte, sur
le commit `a0fbfeb`.

## 1. Seuils de livraison (11.6)

| Contrôle | Seuil | Mesure | État |
| --- | --- | --- | --- |
| Compilation TypeScript stricte | Zéro erreur | `npm run typecheck` : 0 erreur | Atteint |
| `any` dans `src/engine` | Aucun | Aucun (règle ESLint `no-explicit-any` en erreur, `npm run lint` : 0 erreur) | Atteint |
| Tests unitaires | 100 % de réussite | 204 tests sur 204 (détail en section 2) | Atteint |
| Tests de parcours, Chromium | 100 % de réussite | 22 sur 22, en local et sur GitHub | Atteint |
| Tests de parcours, WebKit | 100 % de réussite | 21 sur 21 exécutés, sur GitHub seulement ; le parcours 6 n'y est pas exécuté (voir section 2) | Atteint |
| Lighthouse mobile, performance | Au moins 85 | 98 | Atteint |
| Lighthouse mobile, accessibilité | Au moins 95 | 100 | Atteint |
| Application installable | Oui | Critères vérifiés par script (voir section 3) ; installation réelle non essayée | Atteint, à confirmer sur appareil |
| Budgets de la section 9.4 | Voir section 4 | Voir section 4 | Atteints pour ce qui est mesurable ici |

Aucun test n'est désactivé et aucun seuil n'a été abaissé.

## 2. Tests

| Suite | Commande | Résultat |
| --- | --- | --- |
| Moteur | `npm run test:engine` | 4 fichiers, 76 tests réussis sur 76 |
| Couverture du moteur | `npm run test:coverage` | 96,29 % des lignes de `src/engine` (1 117 sur 1 160), seuil 85 % |
| Formats | `npm run test:formats` | 5 fichiers, 40 tests réussis sur 40 |
| Accordeur | `npm run test:audio` | 3 fichiers, 88 tests réussis sur 88 |
| Parcours | `npm run test:e2e` | Chromium : 22 sur 22. WebKit (GitHub) : 21 réussis, 1 non exécuté. Total GitHub : 43 réussis, 1 non exécuté |

Les 22 parcours sont les 10 parcours de la section 11.4 (le dixième compte deux tailles d'écran),
4 parcours ajoutés pour la priorité 2 (verrouillage d'un placement, fichiers récents, import MIDI,
annotation d'une tablature texte) et 7 parcours ajoutés après les essais sur téléphone
(morceau dense sans chevauchement en 390 × 844 puis en paysage, morceau simple en lignes à 100 %,
plein écran, taille, mise en page d'impression, choix de la tablature affichée sur téléphone,
deux versions ensemble sur grand écran). Les parcours de téléphone tournent dans une fenêtre de
la taille d'un téléphone, pas sur un téléphone : le rendu reste à confirmer sur l'appareil.

Points à connaître :

- **Parcours 6 sous WebKit.** La spécification le définit avec « le faux périphérique audio de
  Chromium ». WebKit n'a pas d'équivalent : le parcours n'y est pas exécuté. L'accordeur n'a donc
  été essayé avec un signal audio que dans Chromium.
- **WebKit en local.** Le moteur WebKit n'est pas installé dans l'environnement de construction :
  ses résultats viennent uniquement de GitHub.
- **Parcours 7 (hors ligne).** Le mode hors ligne simulé de WebKit échouait au rechargement
  (« WebKit encountered an internal error »). Le parcours arrête maintenant un vrai serveur après
  la première visite, puis recharge l'application : plus rien ne répond à cette adresse. Chromium
  coupe en plus le réseau du navigateur.
- **Précision de l'accordeur (11.3)**, sur signaux de synthèse avec bruit blanc 20 dB sous le
  signal : les tests passent avec les seuils de la spécification (2 cents à partir de 80 Hz, 5 cents
  en dessous). Erreur maximale relevée pendant la construction : 0,40 cent à partir de 80 Hz et
  0,29 cent en dessous. Fondamentale atténuée de 20 dB : bonne note reconnue en mode corde. Silence
  et bruit seul : aucune mesure affichée.

## 3. Lighthouse et installation

Lighthouse 12.8.2, émulation mobile, sur la version de production servie en local
(`http://localhost:4173/`, écran de premier lancement) :

| Mesure | Valeur |
| --- | --- |
| Performance | 98 |
| Accessibilité | 100 |
| Bonnes pratiques | 100 |
| Premier affichage de contenu (FCP) | 1,8 s |
| Plus grand élément affiché (LCP) | 2,0 s |
| Temps de blocage total | 50 ms |
| Décalage cumulé de mise en page | 0 |

Lighthouse 12 n'a plus de catégorie « application installable ». Les critères ont été vérifiés par
script sur la version de production :

- manifeste présent : nom AdapTab, affichage `standalone`, adresse de départ `./`, icônes 192 px,
  512 px et 512 px masquable, toutes accessibles ;
- service worker actif, qui contrôle la page, avec son cache de fichiers ;
- rechargement sans réseau réussi (parcours 7) ;
- politique de sécurité de contenu limitée à l'origine ;
- 0 requête vers un autre domaine sur les quatre onglets.

L'installation elle-même (bouton du navigateur, écran d'accueil du téléphone) n'a pas été essayée :
elle fait partie de la recette manuelle de la section 11.5.

L'analyse axe du parcours 8 ne trouve aucun défaut grave sur les quatre onglets, sous Chromium et
sous WebKit.

## 4. Budgets (9.4)

| Sujet | Cible | Mesure | État |
| --- | --- | --- | --- |
| JavaScript du premier chargement, hors alphaTab | Au plus 250 000 octets compressés | 93 419 octets au premier chargement ; 163 459 octets pour tout le JavaScript de l'application hors alphaTab (`npm run budget`) | Atteint |
| alphaTab | Hors budget, chargé à la demande | 319 614 octets compressés, chargés à la première ouverture d'un morceau | Conforme |
| Premier affichage | Moins de 2 s sur un téléphone de milieu de gamme | 1,8 s (FCP de Lighthouse, émulation mobile) ; LCP 2,0 s | Atteint en émulation, non mesuré sur un vrai téléphone |
| Adaptation | Moins de 2 s pour 3 000 notes | 397 ms en local, 328 ms sur GitHub (test du moteur, sous Node) | Atteint |
| Accordeur | Première mesure stable en moins de 500 ms après l'attaque | 49 à 168 ms selon la corde (82 ms sur le mi grave de la guitare, 168 ms sur le si grave de la basse 5 cordes), sur une corde pincée de synthèse | Atteint pour le calcul ; la latence du micro et du navigateur n'est pas comprise |
| Largeurs d'écran | Téléphone, tablette, bureau | Aucun défilement horizontal en 390 × 844 et en 1 280 × 800 (parcours 10) ; pas de test automatique entre 600 et 1 023 px | Atteint pour les tailles testées |
| Navigateurs | Deux dernières versions de Chrome, Edge, Firefox, Safari ; Safari iOS à partir de 16.4 | Chromium et WebKit par Playwright | Firefox, Edge et Safari sur iOS non essayés |

Autres vérifications faites à la main dans Chromium : lecture audio et pause (la banque de sons n'est
demandée qu'au premier appui sur Lecture), impression en PDF (navigation et lecteur masqués,
rapport d'adaptation sur la dernière page, 2 pages pour la démonstration avec barrés).

## 5. Ce qui a été fait au-delà de la priorité 1

Tous les éléments de priorité 2 de la spécification sont réalisés et testés : autre placement d'une
note avec verrouillage (4.2), fichiers récents (4.2, 9.3), import MIDI (6.1), annotations de
tablature texte (6.3), choix du canal d'entrée (7.1), accordage personnalisé (7.3), favoris et
enchaînement de deux accords (8.4). L'import Capella (6.1) est confié à alphaTab comme les autres
formats, sans avoir pu être essayé.

## 6. Ce qui n'a pas été fait ou pas vérifié

| Point | Raison |
| --- | --- |
| Enveloppes Tauri (Windows, macOS, Android, iOS) non compilées | L'environnement n'a ni bibliothèques de vue web de bureau, ni Xcode, ni SDK Android. Le dossier `src-tauri/` et le flux `.github/workflows/tauri.yml` sont préparés et documentés, jamais exécutés. Le micro dans une enveloppe mobile n'a donc pas été essayé |
| Déploiement sur GitHub Pages non exécuté | Le flux `.github/workflows/deploy.yml` ne part qu'à une poussée sur `main`, et la source de Pages doit être réglée sur « GitHub Actions » dans les paramètres du dépôt |
| Recette manuelle de la section 11.5 | Elle revient à Hervé : installation sur téléphone et ordinateur, fichier Guitar Pro personnel, jeu à la guitare sur 16 mesures, accord au micro et par la carte son, mode avion |
| Essais sur de vrais appareils | Aucun micro, aucune interface audio, aucun téléphone dans l'environnement. L'accordeur a été validé sur signaux de synthèse et avec le faux micro de Chromium ; le choix du canal sur une entrée à deux canaux simulée |
| Firefox, Edge, Safari sur iOS | Non installés dans l'environnement ; seuls Chromium et WebKit sont couverts par les parcours |
| Fichiers Guitar Pro et MusicXML du commerce | Les tests utilisent des fichiers produits par alphaTab lui-même (export puis relecture). Aucun fichier Guitar Pro 3 à 8, MusicXML ou Capella venu d'un autre logiciel n'était disponible |
| Compatibilité des licences GPL-3.0-or-later et MPL-2.0 | La section 13.2 demande l'avis d'un juriste ; le choix de licence revient à Hervé |
| Réglage du moteur avec de vrais guitaristes | Les poids de la section 5 sont les valeurs de départ de la spécification (13.3). Exemple connu : dans la vue Grille, la recherche de chemin préfère rester dans une position et peut proposer `xx570x` pour Sol plutôt que l'accord ouvert |
| Limites de l'import MIDI | Rythme ramené à la double croche (les triolets sont déformés), une seule voix par piste, premier tempo et première mesure seulement, percussions ignorées. Un fichier MIDI ne contient pas de notation : ces choix sont consignés dans `docs/DECISIONS.md` |
| Reprises et portées multiples | Les reprises ne sont pas dépliées et seule la première portée d'une piste est adaptée (décisions consignées) |
| Essai par des utilisateurs concernés | Aucun, comme le prévoit la section 13.3 ; l'application ne donne aucun avis médical |
