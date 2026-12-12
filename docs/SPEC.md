# AdapTab : cahier des charges pour Claude Code

Dec 12, 2026 · @Hervé OBEJERO

## 1. Résumé et vision

AdapTab transforme une tablature ou une partition de guitare ou de basse en une version jouable par une main de manche privée d'un ou de plusieurs doigts. L'utilisateur indique quel doigt il ne peut pas utiliser, importe son fichier, et obtient une nouvelle tablature et/ou partition avec des doigtés adaptés, plus un accordeur et un dictionnaire d'accords filtré selon son handicap.

**Consigne à Claude Code.** Ce document est la spécification complète. Tu construis l'application d'une traite en suivant l'ordre de la section 12, sans poser de question : chaque point laissé ouvert est tranché ici ou explicitement laissé à ton jugement. Les noms de fichiers, de types et de fonctions sont en anglais, l'interface est bilingue français et anglais.

**Public.** Guitaristes et bassistes dont un doigt de la main de manche est amputé, raide, paralysé ou immobilisé (séquelle, arthrose, attelle temporaire), et leurs enseignants. Cas de référence : droitier, majeur gauche qui ne plie plus, donc doigts 1, 3 et 4 disponibles.

**Principes non négociables.**

- Gratuit, open source, sans compte, sans publicité, sans télémétrie. Les fichiers importés ne quittent jamais l'appareil : tout le traitement est local.
- Fidélité musicale d'abord : l'application change le doigté avant la position, la position avant les notes. Elle ne retire une note qu'en dernier recours.
- Transparence : chaque modification est marquée dans la partition, comptée dans un rapport, et l'original reste consultable.
- L'utilisateur garde la main : niveau d'adaptation réglable, résultat exportable et réimportable.
- Léger : une application web installable (PWA) qui fonctionne hors ligne, emballée ensuite pour les bureaux et les mobiles.

**Hors périmètre de la version 1.** Reconnaissance de partitions depuis un PDF ou une photo, transcription audio vers tablature, handicap de la main qui attaque les cordes, catalogue de tablatures en ligne, édition complète de partition.

## 2. Ce que dit la recherche

Jouer avec trois doigts de manche est une pratique documentée, et le calcul automatique de doigté est étudié depuis la fin des années 1980. Aucune application repérée pendant la recherche ne combine les deux : c'est la raison d'être d'AdapTab.

### 2.1 Musiciens et techniques documentés

| Cas | Limitation | Adaptations observées | Ce qu'AdapTab en retient |
| --- | --- | --- | --- |
| [Django Reinhardt](https://www.premierguitar.com/lessons/acoustic-lessons/django-gypsy-jazz-chords?rebelltitem=5) | Annulaire et auriculaire gauches brûlés et soudés à 18 ans | Solos à l'index et au majeur ; les doigts abîmés tiennent encore une note ou un petit barré ; accords à 3 ou 4 notes, par exemple fondamentale, sixte, tierce mineure | Voicings réduits à 3 notes, un doigt valide peut tenir deux cordes, un doigt abîmé peut rester utile en barré |
| [Étude de mouvement sur Django](https://www.pubmed.gov/24570018/) (2014) | Même cas, analyse de films d'archive comparée à six guitaristes | Écartement index-majeur plus grand et doigts plus parallèles au manche que les témoins (p < 0,001) | Les doigts restants compensent par l'écart : le modèle autorise des extensions plus larges entre doigts non voisins |
| [Tony Iommi](https://en.wikipedia.org/wiki/Tony_Iommi) | Bouts du majeur et de l'annulaire de la main de manche sectionnés à 17 ans | Prothèses de bout de doigt, cordes très légères, accordage abaissé jusqu'à trois demi-tons, accords de puissance | Conseils de réglage de l'instrument, accord de puissance comme repli d'un accord complet |
| [Témoignages de guitaristes](https://www.thegearpage.net/board/index.php?threads/playing-guitar-with-a-missing-finger-digit.1811759/) | Majeur gauche amputé ou raide | Accords abrégés, pouce pour la basse, accordage ouvert avec bottleneck enfilé sur le doigt abîmé | Option pouce par-dessus le manche, suggestion d'accordage ouvert en évolution |
| [Guides blessure et arthrose](https://guitarwiz.app/articles/playing-guitar-with-hand-injuries/) | Douleur ou raideur de la main de manche | Barrés partiels, substitution d'accord, voicings à trois notes, pouce par-dessus, cordes légères, action basse | Ordre des replis du moteur, page de conseils, avertissement médical |

### 2.2 Les leviers d'adaptation, du plus fidèle au plus intrusif

1. Redoigter : mêmes cordes, mêmes cases, autres doigts.
2. Repositionner : mêmes notes, autre corde ou autre zone du manche.
3. Utiliser une corde à vide quand la note existe à vide.
4. Tenir plusieurs cordes d'une même case avec un seul doigt valide (barré partiel ou complet).
5. Fretter la corde grave avec le pouce par-dessus le manche (option, désactivée par défaut).
6. Réduire l'accord : garder la basse, la tierce, la septième et la note du dessus ; retirer d'abord les doublures, puis la quinte.
7. Renverser ou déplacer une voix intérieure d'une octave.
8. Changer le terrain : capo, accordage ouvert ou abaissé, slide. Ce sont des suggestions à l'utilisateur, pas des transformations automatiques en version 1.

### 2.3 Calcul automatique de doigté

Une même note existe à plusieurs endroits du manche et peut être jouée par plusieurs doigts : le doigté est un problème de plus court chemin. L'approche de référence, issue des travaux de Sayegh (1989), construit un graphe en couches, une couche par note, et cherche le chemin de coût minimal par programmation dynamique. L'étude de [Grozman et Norman (KTH)](https://www.csc.kth.se/utbildning/kth/kurser/DD143X/dkand13/Group7Anders/final/Vladimir.Grozman.Christopher.Norman.report.pdf) détaille une fonction de coût biomécanique écrite avec des professeurs de guitare :

- préférer les positions basses et pénaliser chaque démanché, moins s'il se fait sur une corde à vide ;
- un doigt par case dans une position de main donnée ;
- pénaliser le même doigt sur deux cordes consécutives hors barré ;
- pénaliser les écarts hors de la zone de confort, de façon croissante ;
- pondérer le coût de transition par la durée de la note.

Les limites que les auteurs signalent fixent le cahier des charges du moteur d'AdapTab : leur algorithme est monophonique, son coût ne voit que la note précédente, il ne distingue pas un barré d'un simple index, et il ignore les cases au-delà de la 14. AdapTab doit traiter la polyphonie, les barrés, les notes tenues et tout le manche, avec un ensemble de doigts réduit.

### 2.4 Briques logicielles vérifiées

| Brique | Fait vérifié | Source |
| --- | --- | --- |
| alphaTab (`@coderline/alphatab`) | Lit Guitar Pro 3 à 8, MusicXML, Capella, alphaTex ; écrit Guitar Pro 7+, alphaTex, MIDI ; rendu partition et tablature ; synthétiseur SoundFont intégré ; licence MPL-2.0 ; greffon Vite `@coderline/alphatab-vite` | [Dépôt GitHub](https://www.github.com/CoderLine/alphaTab) |
| alphaTab, export | `Gp7Exporter` et `AlphaTexExporter` produisent un fichier à partir d'un `Score` chargé | [Guide d'export](https://alphatab.net/docs/guides/exporter) |
| alphaTab, doigté | Chaque note porte `leftHandFinger` | [Référence Note](https://www.alphatab.net/docs/reference/types/model/note) |
| pitchy | Méthode de McLeod, `findPitch` renvoie la fréquence et un indice de clarté de 0 à 1, module ESM, licence 0BSD | [Dépôt GitHub](https://github.com/ianprime0509/pitchy) |
| Détection par FFT | Insuffisante pour le mi grave (82,41 Hz) : il faut une méthode temporelle | [Article dev.to](https://dev.to/sendotltd/why-your-web-audio-tuner-sucks-at-low-notes-and-what-to-use-instead-of-fft-391h) |
| Tauri 2 | Cible Windows, macOS, Linux, iOS et Android ; version stable 2.10.1 de mars 2026 | [Wikipedia](<https://en.wikipedia.org/wiki/Tauri_(software_framework)>) |
| Web sur iOS | Micro (`getUserMedia`) depuis iOS 13, hors ligne par service worker depuis 11.3 | [firt.dev](https://firt.dev/notes/pwa-ios/) |
| Magasins d'applications | Apple : 99 USD par an ; Google Play : 25 USD une fois | [Apple](https://developer.apple.com/programs/whats-included/?product=WM) |

## 3. Approches étudiées et choix retenus

AdapTab est une application web installable écrite en TypeScript, dont le moteur d'adaptation est un optimiseur de doigté sous contraintes, emballée par Tauri 2 pour les installeurs natifs. Ces choix sont ceux du concepteur ; Hervé peut les renverser avant le lancement du développement.

### 3.1 Distribution sur les quatre systèmes

| Approche | Avantages | Inconvénients | Verdict |
| --- | --- | --- | --- |
| Application web installable (PWA), puis enveloppes Tauri 2 | Un seul code ; alphaTab est natif en JavaScript ; diffusion gratuite par simple lien, sans magasin ; fonctionne hors ligne ; Tauri couvre Windows, macOS, iOS et Android | Sur iOS, l'installation depuis Safari est manuelle ; les enveloppes mobiles Tauri demandent un réglage des permissions micro | Retenue |
| Flutter | Vraie application native sur les quatre systèmes | Pas d'équivalent d'alphaTab : il faudrait réécrire la lecture Guitar Pro et le rendu de partition | Écartée |
| Electron pour le bureau et Capacitor pour le mobile | Outils mûrs | Deux enveloppes à maintenir ; Electron embarque un navigateur complet, contraire à l'objectif de légèreté | Écartée |

Conséquence pratique : la PWA est le produit. Elle doit être complète et testée à la fin du développement. Les enveloppes natives sont une étape de finition, détaillée en section 13.

### 3.2 Moteur d'adaptation

| Approche | Principe | Limite | Verdict |
| --- | --- | --- | --- |
| Table de substitutions | Remplacer chaque accord connu par une forme préparée à l'avance | Ne traite ni les lignes mélodiques ni les accords absents de la table | Écartée comme moteur, gardée comme source de cas de test |
| Plus court chemin sous contraintes, avec replis musicaux | Énumérer les formes de main jouables sans le doigt retiré, choisir la suite la moins coûteuse, réduire l'accord seulement si rien n'est jouable | Demande un réglage des coûts par des tests | Retenue |
| Apprentissage automatique | Modèle entraîné à produire des tablatures | Aucun corpus de doigtés de guitaristes handicapés ; lourd à embarquer | Écartée |

### 3.3 Pile technique

| Rôle | Choix |
| --- | --- |
| Langage et outillage | TypeScript en mode strict, Vite, gestionnaire npm |
| Interface | React, CSS avec variables (pas de bibliothèque de composants), état global avec Zustand |
| Partitions | alphaTab pour lire, afficher, jouer et exporter |
| Accordeur | Web Audio et pitchy (méthode de McLeod) |
| Théorie musicale | Tables internes (section 8), sans dépendance |
| Hors ligne | `vite-plugin-pwa` (service worker et manifeste) |
| Tests | Vitest pour le moteur, Playwright pour les parcours |
| Enveloppes natives | Tauri 2 |

Claude Code installe la dernière version stable de chaque bibliothèque et lit ses définitions de types installées avant d'écrire le code qui l'appelle. Il ne se fie pas à sa mémoire pour une signature d'API.

## 4. Périmètre fonctionnel et écrans

L'application a quatre onglets : Adapter, Accordeur, Accords, Réglages. Sur téléphone ils sont en barre basse, sur grand écran en colonne à gauche. Priorité 1 = indispensable à la livraison ; priorité 2 = à faire dans la même passe si tout le reste est vert.

### 4.1 Premier lancement et profil de main

Un assistant en trois étapes crée le profil, modifiable ensuite dans Réglages. Le profil est enregistré localement et s'applique à toute l'application.

| Réglage | Valeurs | Défaut |
| --- | --- | --- |
| Main de manche | Gauche (guitariste droitier), droite (guitariste gaucher) | Gauche |
| Doigts indisponibles | Index (1), majeur (2), annulaire (3), auriculaire (4), un ou plusieurs ; au moins un doigt reste disponible | Aucun |
| Pouce par-dessus le manche | Oui, non | Non |
| Taille de main | Petite, moyenne, grande | Moyenne |
| Instrument par défaut | Guitare 6 cordes, basse 4 cordes, basse 5 cordes | Guitare 6 cordes |
| Noms des notes | Do Ré Mi, C D E | Selon la langue |

Le choix des doigts se fait en touchant les doigts d'un dessin de main vu côté paume, numérotés 1 à 4 et T pour le pouce. Un doigt indisponible apparaît en cercle vide, comme dans le logo. Quand la main de manche est la droite, tous les diagrammes de manche et d'accords sont affichés en miroir.

### 4.2 Onglet Adapter (priorité 1)

Parcours : importer, choisir la piste, régler, lire le résultat, exporter.

1. **Importer.** Glisser-déposer, sélecteur de fichier, ou collage de texte. Formats en section 6. Trois morceaux de démonstration libres de droits sont fournis (une mélodie, une suite d'accords ouverts, un passage avec barrés), écrits par Claude Code en alphaTex.
2. **Choisir la piste.** Si le fichier a plusieurs pistes, lister celles à cordes frettées (guitare, basse) avec leur accordage. Les autres pistes restent audibles à la lecture mais ne sont pas adaptées.
3. **Régler le niveau d'adaptation.**

| Niveau | Ce que le moteur a le droit de faire | Usage |
| --- | --- | --- |
| Doigtés seulement | Changer les doigts ; cordes et cases intactes | Vérifier si le morceau est déjà jouable |
| Mêmes notes | Changer les doigts et déplacer les notes sur le manche ; aucune note modifiée | Fidélité totale à l'oreille |
| Jouable avant tout (défaut) | Tout ce qui précède, puis réduire ou renverser un accord quand rien d'autre n'est jouable | Obtenir une version jouable de bout en bout |

4. **Lire le résultat.** Affichage au choix : tablature, partition, ou les deux. Les numéros de doigts sont affichés. Chaque note modifiée est colorée selon le type de changement (section 10.4). Un bouton bascule entre l'original et l'adapté ; sur grand écran les deux peuvent être affichés l'un au-dessus de l'autre. Lecture audio avec lecture/pause, tempo de 25 à 150 %, boucle sur une sélection de mesures.
5. **Rapport d'adaptation.** Un panneau résume : nombre de notes redoigtées, déplacées, simplifiées, non jouables ; score de difficulté avant et après ; liste cliquable des mesures signalées.
6. **Exporter.** Guitar Pro (.gp), alphaTex, MIDI, tablature texte (.txt), impression ou PDF par la fonction d'impression du système.

Priorité 2 : toucher une note ouvre la liste des autres placements jouables (corde, case, doigt) calculés par le moteur ; en choisir un le verrouille et relance le calcul autour. Priorité 2 : liste des fichiers récents conservés sur l'appareil, original et version adaptée.

### 4.3 Onglet Accordeur (priorité 1)

Spécifié en section 7 : choix de l'entrée audio, instrument et accordage, mode automatique ou corde par corde, aiguille en cents, diapason réglable.

### 4.4 Onglet Accords (priorité 1)

Spécifié en section 8 : choisir une fondamentale et un type d'accord, voir les positions jouables avec le profil de main, classées de la plus facile à la plus difficile, avec les doigts, les notes, l'écoute, et la forme standard barrée quand elle n'est pas jouable.

### 4.5 Onglet Réglages (priorité 1)

Profil de main, langue (français, anglais, détection automatique), thème (clair, sombre, système), diapason, entrée audio, effacement des données locales. Une page Conseils reprend les adaptations matérielles relevées en section 2 (cordes légères, action basse, capo, accordages ouverts, slide) avec un avertissement : l'application ne remplace pas l'avis d'un médecin ou d'un kinésithérapeute de la main, et toute douleur impose d'arrêter. Une page À propos liste les licences des bibliothèques et les sources de ce document.

## 5. Moteur d'adaptation

Le moteur reçoit une piste, un instrument et un profil de main ; il rend la même piste où chaque note a une corde, une case et un doigt autorisé, avec le journal de tout ce qui a changé. C'est du TypeScript pur, sans accès au DOM, déterministe, exécuté dans un Web Worker. Il ne dépend pas d'alphaTab : un adaptateur convertit le modèle d'alphaTab vers les types ci-dessous et retour.

### 5.1 Types

```ts
// Doigts de la main de manche. 0 = pouce (noté T), 1 = index, 2 = majeur, 3 = annulaire, 4 = auriculaire.
type Finger = 0 | 1 | 2 | 3 | 4;

interface HandProfile {
  frettingHand: 'left' | 'right';
  unavailable: Finger[];          // doigts 1 à 4 interdits ; jamais les quatre à la fois
  thumbOver: boolean;             // autorise le pouce sur la corde la plus grave (guitare seulement)
  handSize: 'S' | 'M' | 'L';      // facteur d'échelle des écarts : 0.9, 1.0, 1.1
}

interface Instrument {
  kind: 'guitar' | 'bass';
  tuning: number[];               // notes MIDI à vide, de la corde 1 (aiguë) à la plus grave
  scaleLengthMm: number;          // 648 par défaut en guitare, 864 en basse
  fretCount: number;              // 22 par défaut en guitare, 20 en basse
  capo: number;                   // 0 = pas de capo ; les cases sont comptées depuis le capo
}

interface NoteEvent {
  id: string;
  tick: number;                   // début, en ticks MIDI
  durationTicks: number;
  msFromPrevOnset: number;        // temps réel depuis l'attaque précédente, calculé avec le tempo
  pitch: number;                  // hauteur MIDI réelle
  string: number;                 // placement d'origine
  fret: number;
  originalFinger?: Finger;        // si le fichier en fournit un
  fx: { tied?: boolean; hammerOrPull?: boolean; slide?: boolean; bend?: boolean;
        harmonic?: boolean; dead?: boolean; letRing?: boolean; tapped?: boolean };
}

interface Placement {
  string: number;
  fret: number;                   // 0 = corde à vide
  finger: Finger | null;          // null pour une corde à vide ou une note en tapping
  barre: boolean;                 // vrai si ce doigt tient plusieurs cordes dans cette forme
}

type ChangeKind =
  | 'refingered'    // même corde, même case, doigt imposé par le profil
  | 'moved'         // même hauteur, autre corde ou autre case
  | 'octave'        // même nom de note, autre octave
  | 'removed'       // note retirée de l'accord
  | 'legatoRemoved' // liaison (hammer-on, pull-off) remplacée par une attaque
  | 'unplayable';   // laissée telle quelle et signalée

interface AdaptedNote extends NoteEvent { placement: Placement; change: ChangeKind | null; }

interface AdaptationResult {
  notes: AdaptedNote[];
  removed: NoteEvent[];
  report: {
    counts: Record<ChangeKind, number>;
    playableBarsBefore: number;   // part des mesures jouables sans rien changer, de 0 à 1
    playableBarsAfter: number;
    difficultyByBar: number[];    // 0 à 10
    flaggedBars: number[];
  };
}

// Point d'entrée unique du moteur.
declare function adapt(
  notes: NoteEvent[], instrument: Instrument, profile: HandProfile,
  level: 'fingeringOnly' | 'sameNotes' | 'playableFirst',
  locks?: Record<string, Placement>,     // placements verrouillés par l'utilisateur
  onProgress?: (ratio: number) => void
): AdaptationResult;
```

### 5.2 Tranches

Le moteur découpe la piste en tranches. Une tranche commence à chaque instant où au moins une note est attaquée ; elle contient ces notes et celles qui sonnent encore.

- Une note tenue garde son placement tant qu'elle sonne : c'est une contrainte dure entre tranches voisines.
- Une note liée (`tied`) hérite du placement de la note qu'elle prolonge.
- Une note `letRing` est tenue jusqu'à la fin de la mesure ou jusqu'à la réutilisation de sa corde.
- Une note étouffée (`dead`) ou une harmonique naturelle occupe un doigt à sa case comme une note frettée.
- Une note en tapping (`tapped`) est ignorée : elle garde son placement, sans doigt de main de manche.
- Un silence d'au moins une mesure libère la main : le coût de transition suivant est nul.

### 5.3 Géométrie du manche

Les écarts sont mesurés en millimètres, pas en cases, pour que le même modèle vaille en haut et en bas du manche, en guitare comme en basse.

```latex
d(n) = L \left(1 - 2^{-n/12}\right) \qquad p(n) = \frac{d(n-1) + d(n)}{2}
```

d(n) est la distance du sillet à la frette n, L le diapason en millimètres, p(n) le point d'appui du doigt à la case n. L'écart entre deux doigts posés aux cases a et b vaut la valeur absolue de p(a) moins p(b). Avec un capo, n est compté depuis le sillet réel pour la géométrie et depuis le capo pour l'affichage.

### 5.4 Contraintes dures d'une forme de main

Une forme de main attribue un doigt à chaque note frettée d'une tranche. Elle est valide si toutes ces règles sont respectées :

1. Aucun doigt indisponible n'est utilisé.
2. Un doigt appuie sur une seule case. Il peut tenir plusieurs cordes à cette case : c'est un barré.
3. Dans l'étendue de cordes d'un barré, toute corde qui sonne est frettée à la case du barré ou plus haut par un autre doigt. Jamais à vide, jamais plus bas.
4. Un barré de l'index peut couvrir toutes les cordes. Un barré du majeur ou de l'auriculaire couvre au plus 2 cordes voisines, un barré de l'annulaire au plus 3.
5. Ordre des doigts le long du manche : pour deux doigts i < j parmi 1 à 4, la case de i est inférieure ou égale à celle de j.
6. Chaque paire de doigts utilisés respecte l'écart maximal du tableau ci-dessous, multiplié par le facteur de taille de main.
7. Le pouce n'est utilisable que si l'option est active, en guitare, sur la corde la plus grave, jusqu'à la case 12, et à une case de l'index au plus.
8. Une corde ne porte qu'une note à la fois.

| Paire de doigts | Écart de confort (mm) | Écart maximal (mm) |
| --- | --- | --- |
| 1 et 2 | 45 | 70 |
| 2 et 3 | 35 | 55 |
| 3 et 4 | 35 | 55 |
| 1 et 3 | 75 | 100 |
| 2 et 4 | 65 | 90 |
| 1 et 4 | 105 | 135 |

Ces valeurs sont le point de départ du concepteur, calées pour qu'un doigt par case en première position de guitare (cases 1 à 4) soit exactement au confort, et que la technique 1, 2, 4 de la basse en bas du manche soit valide. Quand le majeur est retiré, l'index et l'annulaire deviennent voisins de fait et gardent leur écart propre (75 et 100 mm) : c'est ce qui permet de couvrir trois cases avec trois doigts.

### 5.5 Coût de confort d'une forme

Plus le coût est bas, plus la forme est facile. Le coût d'une forme est la somme de ces termes :

| Terme | Valeur de départ |
| --- | --- |
| Étirement, par paire de doigts | 0 jusqu'au confort ; au-delà, 6 × ((écart − confort) / (maximal − confort))² |
| Position | 0,1 par case de l'index au-dessus de la case 1 ; 0,3 de plus par case au-dessus de la 12 |
| Barré de l'index | 1 pour 2 cordes, 2 pour 3 cordes et plus |
| Barré d'un autre doigt | 3,5 pour 2 cordes, 5 pour 3 cordes |
| Doigt utilisé, par note | index 0, majeur 0, annulaire 0,3, auriculaire 0,8, pouce 2,5 |
| Croisement | 3 par paire de doigts à la même case dont le plus petit numéro est du côté aigu |
| Corde muette à l'intérieur d'un accord de 3 notes et plus | 2 par corde à étouffer |
| Note déplacée par rapport à l'original | 1,5 par note, pour préférer la tablature d'origine quand elle est jouable |
| Doigté d'origine conservé | −0,3 par note |

La position de main d'une forme est la case de l'index ; si l'index n'est pas utilisé, c'est la plus petite valeur de (case − rang nominal du doigt), le rang nominal valant 0 pour l'index, 1 pour le majeur, 2 pour l'annulaire, 3 pour l'auriculaire, avec un minimum de 1. Une tranche sans note frettée hérite de la position précédente.

### 5.6 Coût de transition entre deux tranches

| Terme | Valeur de départ |
| --- | --- |
| Démanché | 2, plus 1 par tranche de 30 mm de déplacement de la position de main |
| Démanché facilité | Coût du démanché divisé par 2 si l'une des deux tranches contient une corde à vide, ou si un silence d'au moins une noire les sépare ; réduit de 30 % si un même doigt glisse sur la même corde |
| Même doigt, autre corde, autre case, sans barré | 4 |
| Même doigt, même case, corde voisine (roulé) | 2,5 |
| Même doigt, même corde, autre case | 1,5 |
| Facteur de vitesse | Le total est multiplié par 250 / (temps en ms entre les deux attaques), borné entre 0,5 et 4 |

Contraintes dures de technique, vérifiées à la transition :

- Hammer-on ou pull-off : même corde, deux doigts différents dans le bon ordre, ou départ d'une corde à vide. Si aucun candidat ne le permet, la liaison est retirée et la note est attaquée (`legatoRemoved`).
- Glissé : même corde et même doigt pour les deux notes.
- Tiré (bend) : tout doigt disponible ; coût supplémentaire de 1 pour l'index et de 2 pour l'auriculaire, réduit de 0,5 si un doigt disponible de numéro inférieur est libre pour soutenir.

### 5.7 Candidats d'une tranche

Pour chaque tranche, le moteur construit la liste des formes de main possibles :

1. Pour chaque note, lister les placements (corde, case) qui donnent sa hauteur. Au niveau Doigtés seulement, il n'y a que le placement d'origine. Une note tenue ou verrouillée n'a que son placement courant.
2. Combiner les placements, une note par corde. Écarter d'emblée les combinaisons dont les notes frettées s'étalent sur plus que l'écart maximal 1 et 4.
3. Pour chaque combinaison, énumérer par retour arrière les attributions de doigts qui respectent les contraintes de 5.4, barrés compris.
4. Calculer le coût de confort, garder les 12 meilleures formes. La forme qui conserve les placements d'origine est toujours gardée si elle est valide.
5. Si la liste est vide, passer aux replis de 5.9.

### 5.8 Recherche du meilleur enchaînement

Le moteur applique l'algorithme de Viterbi sur la suite des tranches : le meilleur coût d'une forme à la tranche t est son coût de confort plus le minimum, sur les formes de la tranche t − 1, de leur meilleur coût plus le coût de transition. Deux formes qui placent différemment une même note tenue sont incompatibles. À égalité, la position la plus basse gagne, puis la forme qui change le moins de notes. La complexité est linéaire en nombre de tranches ; objectif de performance : moins de 2 secondes pour 3 000 notes sur un téléphone de milieu de gamme, avec des événements de progression.

### 5.9 Replis quand une tranche n'a aucune forme valide

Aux niveaux Doigtés seulement et Mêmes notes, la tranche garde ses placements d'origine, ses notes sont marquées `unplayable`, et ses transitions coûtent zéro. Au niveau Jouable avant tout, le moteur essaie dans l'ordre et s'arrête au premier succès :

1. Retirer les doublures : notes de même nom que la basse ou que la note du dessus, placées entre les deux.
2. Retirer la quinte juste, si elle n'est ni la basse ni la note du dessus.
3. Déplacer une voix intérieure d'une octave, vers le haut puis vers le bas.
4. Retirer les notes par priorité croissante jusqu'à trouver une forme valide.

| Priorité de conservation | Note |
| --- | --- |
| 1 (retirée en dernier) | Note du dessus, qui porte la mélodie |
| 2 | Basse |
| 3 | Tierce majeure ou mineure |
| 4 | Septième |
| 5 | Extensions et altérations (neuvième, onzième, treizième, quinte altérée) |
| 6 | Quinte juste |
| 7 (retirée en premier) | Doublures |

La fondamentale de l'accord vient du nom d'accord porté par le fichier quand il existe ; sinon de la reconnaissance par gabarit de la section 8 ; à défaut, la basse est prise pour fondamentale. La recherche explore les sous-ensembles de notes par perte de priorité croissante, 64 sous-ensembles au plus. Une tranche réduite à une seule note est toujours jouable si la note est dans la tessiture. Chaque note retirée ou déplacée est journalisée.

### 5.10 Cas particuliers

- Accordages non standard, guitares 7 cordes, basses 5 et 6 cordes : le moteur ne suppose rien d'autre que le tableau `tuning`.
- Pistes de batterie, de clavier ou de voix : jamais adaptées.
- Le moteur ne transpose pas, ne change ni l'accordage ni le capo. Ces pistes d'amélioration sont en section 13.
- Un profil sans aucun doigt retiré est valide : le moteur sert alors de calculateur de doigté ordinaire, ce qui sert aussi aux tests.

### 5.11 Difficulté et rapport

La difficulté d'une mesure est 10 × (1 − exp(−c / 8)), où c est le coût moyen par tranche de la mesure, confort plus transition. Une mesure est dite jouable si aucune de ses notes n'est `unplayable`. Le rapport donne la part de mesures jouables avant adaptation (placements d'origine évalués avec le profil) et après, les compteurs par type de changement et la liste des mesures signalées.

### 5.12 Réglage

Tous les poids et seuils de cette section vivent dans un seul fichier `src/engine/weights.ts`. Les tests de la section 11 fixent des comportements attendus, pas des valeurs de poids : Claude Code ajuste les poids si un test de comportement échoue, et consigne chaque ajustement dans `docs/engine-tuning.md`.

## 6. Formats d'import et d'export

AdapTab lit les formats Guitar Pro, MusicXML et alphaTex par alphaTab, et les tablatures texte et grilles d'accords par deux analyseurs maison. Tout est traité sur l'appareil, sans envoi réseau, pour des fichiers jusqu'à 20 Mo (20 000 000 octets).

### 6.1 Import

| Format | Extensions | Lecture | Priorité |
| --- | --- | --- | --- |
| Guitar Pro 3 à 8 | .gp3 .gp4 .gp5 .gpx .gp | alphaTab | 1 |
| MusicXML | .musicxml .xml .mxl | alphaTab | 1 |
| alphaTex | .atex .alphatex | alphaTab | 1 |
| Tablature texte (ASCII) | .txt .tab, ou texte collé | Analyseur maison (6.3) | 1 |
| Grille d'accords avec paroles, ChordPro | .txt .cho .chopro .pro, ou texte collé | Analyseur maison (6.4) | 1 |
| Capella | .capx | alphaTab | 2 |
| MIDI | .mid .midi | Bibliothèque au choix de Claude Code ; les placements sont entièrement calculés par le moteur | 2 |

Détection : un fichier binaire ou XML est d'abord confié à alphaTab ; s'il échoue, message d'erreur clair. Un fichier texte passe par les heuristiques de 6.3 et 6.4 ; s'il contient les deux (accords et tablature), les deux vues sont proposées.

Non pris en charge, avec un message qui dit quoi faire : PowerTab (.ptb) et TablEdit (.tef) sont à convertir en Guitar Pro ou MusicXML depuis un éditeur qui les importe ([Guitar Pro 8 le fait](https://www.guitar-pro.com/docs/gp8/import-export/import/import-musicxml-powertab-tabledit)) ; PDF et images ne sont pas lisibles.

Un fichier MusicXML ou MIDI sans information de tablature n'a pas de placements d'origine. L'adaptateur place alors chaque note sur la corde qui donne la case la plus basse, et le niveau Doigtés seulement est désactivé pour ce fichier.

### 6.2 Adaptateur alphaTab

- À l'import : parcourir Score, Track, Staff, Bar, Voice, Beat, Note et produire les `NoteEvent` du moteur, avec les ticks, le tempo en vigueur, l'accordage et le capo de la portée.
- Vérifier dans les types installés la convention de numérotation des cordes d'alphaTab et la convertir vers celle du moteur (corde 1 = la plus aiguë). Un test unitaire verrouille cette conversion.
- Au retour : écrire corde, case et `leftHandFinger` sur chaque note, supprimer les notes retirées, transformer en silence un temps devenu vide, retirer les liaisons marquées `legatoRemoved`, puis appeler la méthode de consolidation du modèle documentée par alphaTab avant de relancer le rendu.
- L'original reste intact : la version adaptée est construite sur un second `Score` obtenu en relisant les octets du fichier.
- Les types de changement sont conservés dans une table à côté du `Score` (clé : identifiant de note), utilisée pour la coloration et le rapport.

### 6.3 Analyseur de tablature texte

1. Repérer les systèmes : 4 à 8 lignes consécutives composées surtout de tirets et de chiffres, avec ou sans nom de corde en tête (`e|`, `B|`, `G|`, `D|`, `A|`, `E|`) et barres de mesure `|`.
2. Le nombre de lignes donne le nombre de cordes : 6 pour la guitare, 4 pour la basse, 5 ou 7 selon le cas. Les noms de corde donnent l'accordage ; sans eux, accordage standard, et l'utilisateur peut le corriger.
3. Lire colonne par colonne. Deux chiffres accolés forment une seule case si le nombre est inférieur ou égal à 24, sinon deux cases. Les notes alignées sur une même colonne sont simultanées.
4. Reconnaître `h` (hammer-on), `p` (pull-off), `/` et `\` (glissés), `b` et `r` (tiré et relâché), `~` (vibrato), `x` (note étouffée), `(n)` (note fantôme), `<n>` (harmonique).
5. Le rythme n'existe pas dans ce format : chaque colonne jouée devient une croche, les mesures suivent les barres du texte, et le fichier est marqué « rythme non renseigné ». Dans ce cas la vue Partition est désactivée, la lecture audio reste possible à titre indicatif, et le facteur de vitesse du moteur vaut 1.
6. Les lignes de texte entre les systèmes (titres de section, paroles) sont conservées comme annotations quand c'est possible (priorité 2).
7. Le résultat est converti en `Score` alphaTab pour que l'affichage, la lecture et l'export soient communs à tous les formats.

### 6.4 Analyseur de grilles d'accords

- Une ligne est une ligne d'accords si au moins 70 % de ses mots sont des symboles d'accord : fondamentale de A à G avec altération éventuelle, qualité (m, min, maj, dim, aug, sus, add, chiffres), basse après une barre oblique. Les noms latins (Do, Ré, Mi, Fa, Sol, La, Si) sont acceptés.
- Le format ChordPro est accepté : accords entre crochets dans les paroles, directives entre accolades.
- Résultat : une vue Grille adaptée. Les paroles sont affichées avec leurs accords ; chaque accord ouvre son diagramme adapté au profil ; un bandeau liste tous les accords du morceau avec la meilleure position jouable, choisie pour limiter les déplacements d'un accord au suivant (même recherche de chemin qu'en 5.8, sur les positions du dictionnaire).
- Export : texte avec les positions en notation de cases (par exemple `x02210`) et impression avec diagrammes.

### 6.5 Export

| Format | Moyen | Contenu |
| --- | --- | --- |
| Guitar Pro (.gp) | `Gp7Exporter` d'alphaTab | Piste adaptée avec doigtés ; les autres pistes inchangées |
| alphaTex (.atex) | `AlphaTexExporter` d'alphaTab | Idem, en texte |
| MIDI (.mid) | Générateur MIDI d'alphaTab | Notes adaptées |
| Tablature texte (.txt) | Générateur maison | Tablature, ligne de doigtés sous chaque système, astérisque sur les notes modifiées, légende |
| Impression ou PDF | Impression du système avec une feuille de style dédiée | Partition et/ou tablature, rapport d'adaptation en dernière page |

Sur mobile, le partage du système est proposé quand il est disponible. Le nom du fichier exporté reprend celui de l'original suivi de `adaptab`.

## 7. Accordeur guitare et basse

L'accordeur mesure la fondamentale par la méthode de McLeod sur le signal temporel, de 27 Hz à 1 400 Hz, et affiche l'écart en cents avec la corde visée. Il fonctionne avec le micro de l'appareil ou avec une entrée de carte son, sans rien enregistrer ni envoyer.

### 7.1 Chaîne audio

1. Demander le micro avec `getUserMedia`, en désactivant les traitements de voix : `echoCancellation`, `noiseSuppression` et `autoGainControl` à `false`, un seul canal.
2. Après l'autorisation, lister les entrées avec `enumerateDevices` et laisser l'utilisateur choisir ; mémoriser son choix. Priorité 2 : choix du canal d'une interface multicanale.
3. Graphe Web Audio : source du flux, filtre passe-haut à 20 Hz, `AnalyserNode` lu en domaine temporel (`getFloatTimeDomainData`). Aucune sortie vers les haut-parleurs.
4. Analyse environ 30 fois par seconde avec `PitchDetector.forFloat32Array(N)` de pitchy, puis `findPitch(tampon, fréquenceÉchantillonnage)`, qui rend la fréquence et la clarté.
5. Une mesure est retenue si la clarté vaut au moins 0,9, si le niveau efficace dépasse −50 dBFS et si la fréquence est dans la plage de l'instrument. L'affichage suit la médiane des 5 dernières mesures retenues et reste figé 1 seconde après la fin du signal.
6. En mode corde, la mesure, sa moitié et son double sont comparés à la cible et la plus proche est gardée : cela corrige les erreurs d'octave des micros qui coupent le grave.
7. Arrêter les pistes audio en quittant l'onglet. Garder l'écran allumé pendant l'accordage quand le système le permet.

Taille de la fenêtre d'analyse, à 48 000 Hz :

| Mode | Fenêtre N | Durée N / fs | Note la plus grave | Périodes dans la fenêtre |
| --- | --- | --- | --- | --- |
| Guitare | 4 096 échantillons | 85,3 ms | Mi1 grave, 82,41 Hz (période 12,1 ms) | 7,0 |
| Basse | 8 192 échantillons | 170,7 ms | Si grave d'une 5 cordes, 30,87 Hz (période 32,4 ms) | 5,3 |

### 7.2 Calculs

```latex
f(n) = f_{La} \cdot 2^{(n - 69)/12} \qquad c = 1200 \cdot \log_2\left(\frac{f}{f_{cible}}\right)
```

f(n) est la fréquence de la note MIDI n, le diapason f La valant 440 Hz par défaut, réglable de 415 à 466 Hz par pas de 1 Hz. c est l'écart en cents. Exemple : 81,5 Hz mesurés sur la corde de mi grave (82,41 Hz) donnent 1200 × log2(81,5 / 82,41) = −19,2 cents, donc trop bas. La corde est déclarée juste quand l'écart reste dans ±3 cents.

### 7.3 Accordages fournis

| Instrument | Accordage | Cordes, de la plus grave à la plus aiguë |
| --- | --- | --- |
| Guitare | Standard | Mi La Ré Sol Si Mi (82,41 / 110,00 / 146,83 / 196,00 / 246,94 / 329,63 Hz) |
| Guitare | Un demi-ton plus bas | Mi♭ La♭ Ré♭ Sol♭ Si♭ Mi♭ |
| Guitare | Drop D | Ré La Ré Sol Si Mi |
| Guitare | DADGAD | Ré La Ré Sol La Ré |
| Guitare | Open G | Ré Sol Ré Sol Si Ré |
| Guitare | Open D | Ré La Ré Fa♯ La Ré |
| Guitare | Open E | Mi Si Mi Sol♯ Si Mi |
| Guitare 7 cordes | Standard | Si Mi La Ré Sol Si Mi |
| Basse 4 cordes | Standard | Mi La Ré Sol (41,20 / 55,00 / 73,42 / 98,00 Hz) |
| Basse 4 cordes | Drop D | Ré La Ré Sol |
| Basse 5 cordes | Standard | Si Mi La Ré Sol (si grave à 30,87 Hz) |

Quand une tablature est ouverte, un bouton « Accorder comme ce morceau » charge son accordage. Priorité 2 : éditeur d'accordage personnalisé.

### 7.4 Modes et interface

- Trois modes : automatique (corde la plus proche dans l'accordage choisi), corde (l'utilisateur touche la corde à accorder), chromatique (demi-ton le plus proche).
- Affichage : nom de la note en grand, cadran de −50 à +50 cents, valeur en cents et en hertz, rangée de cordes, indicateur de niveau.
- L'état ne repose jamais sur la couleur seule : texte « trop bas », « juste », « trop haut » et flèche. Les lecteurs d'écran reçoivent une annonce à chaque changement d'état, pas à chaque mesure.
- Bouton « note de référence » : joue la note cible sur la sortie audio.
- États à prévoir : autorisation refusée (expliquer comment la rendre), aucun signal, signal trop faible, écrêtage.

### 7.5 Niveaux, pour l'entrée carte son

L'indicateur de niveau est gradué en dBFS crête. Zone conseillée : crêtes entre −18 et −6 dBFS ; alerte d'écrêtage à partir de −1 dBFS. La page d'aide rappelle deux repères : le niveau ligne professionnel nominal est de +4 dBu, soit 1,228 V efficaces ; une guitare ou une basse passive délivre un niveau instrument nettement plus faible et se branche sur une entrée instrument à haute impédance, de l'ordre de 1 MΩ. Avec le micro d'un téléphone, approcher l'instrument à quelques dizaines de centimètres et couper les autres sources suffit.

## 8. Dictionnaire d'accords adapté

Le dictionnaire ne contient aucune position préenregistrée : il calcule, pour chaque accord, les positions jouables avec le profil de main, à l'aide du même modèle de main que le moteur (5.4 et 5.5). Il fonctionne donc pour tout doigt retiré, tout accordage et tout instrument.

### 8.1 Types d'accords

Intervalles en demi-tons au-dessus de la fondamentale. Les notes essentielles doivent figurer dans toute position ; les autres peuvent être omises.

| Famille | Symbole | Intervalles | Notes omissibles |
| --- | --- | --- | --- |
| Triades | (majeur) | 0 4 7 | aucune |
| Triades | m | 0 3 7 | aucune |
| Triades | 5 | 0 7 | aucune |
| Triades | dim | 0 3 6 | aucune |
| Triades | aug | 0 4 8 | aucune |
| Suspendus | sus2 | 0 2 7 | aucune |
| Suspendus | sus4 | 0 5 7 | aucune |
| Suspendus | 7sus4 | 0 5 7 10 | quinte |
| Sixtes | 6 | 0 4 7 9 | quinte |
| Sixtes | m6 | 0 3 7 9 | quinte |
| Septièmes | 7 | 0 4 7 10 | quinte |
| Septièmes | maj7 | 0 4 7 11 | quinte |
| Septièmes | m7 | 0 3 7 10 | quinte |
| Septièmes | m(maj7) | 0 3 7 11 | quinte |
| Septièmes | m7b5 | 0 3 6 10 | aucune |
| Septièmes | dim7 | 0 3 6 9 | aucune |
| Étendus | add9 | 0 4 7 14 | quinte |
| Étendus | 9 | 0 4 7 10 14 | quinte |
| Étendus | maj9 | 0 4 7 11 14 | quinte |
| Étendus | m9 | 0 3 7 10 14 | quinte |
| Étendus | 11 | 0 7 10 14 17 | quinte, neuvième |
| Étendus | 13 | 0 4 7 10 14 21 | quinte, neuvième |
| Altérés | 7b9 | 0 4 7 10 13 | quinte |
| Altérés | 7#9 | 0 4 7 10 15 | quinte |

Une basse imposée (accord avec barre oblique, comme D/F#) est acceptée pour tous les types.

### 8.2 Calcul des positions

1. Balayer le manche par fenêtres de 5 cases, de la case 0 à la case 12. Pour chaque corde : muette, à vide si sa note appartient à l'accord, ou frettée à une case de la fenêtre dont la note appartient à l'accord.
2. Garder les combinaisons qui ont au moins 3 cordes sonnantes (2 pour l'accord de puissance), toutes les notes essentielles, la fondamentale ou la basse imposée à la note la plus grave, et au plus une corde muette entre deux cordes sonnantes.
3. Pour chaque combinaison, chercher le meilleur doigté valide pour le profil (contraintes 5.4, coût 5.5). Sans doigté valide, la combinaison est rejetée.
4. Note finale = coût de confort, plus 1 par note omissible absente, moins 0,3 par corde sonnante. Une option « renversements » autorise une autre note à la basse, avec une pénalité de 1,5.
5. Dédoublonner, trier par note croissante, garder 8 positions. Étiquette : facile en dessous de 3, moyen de 3 à 6, difficile au-delà.
6. Le calcul tourne dans le Web Worker ; les résultats sont mis en cache par profil, accordage et accord.

La meilleure position calculée pour une main complète sert de référence. Si elle n'est pas jouable avec le profil, elle est affichée en grisé avec la mention « forme standard, non jouable avec ce profil », à côté de la position adaptée qui partage le plus de notes avec elle.

### 8.3 Reconnaissance d'accord

À partir d'un ensemble de notes et d'une basse, la fonction `identifyChord` compare les noms de notes aux gabarits du tableau pour les 12 fondamentales. Score = notes du gabarit présentes, moins notes étrangères, moins 2 par note essentielle absente ; à égalité, la fondamentale égale à la basse gagne. Elle sert aux replis du moteur (5.9) et à l'affichage du nom d'accord d'une tranche.

### 8.4 Interface

- Sélecteurs : fondamentale (12 notes), type (regroupé par famille), basse optionnelle, instrument et accordage.
- Chaque position est une carte avec un diagramme vertical : sillet en haut, numéro de case quand la position dépasse la case 1, pastilles portant le numéro du doigt, barré dessiné comme une barre arrondie, « o » pour une corde à vide, « x » pour une corde muette. Sous les cordes, au choix : noms des notes ou degrés.
- Bouton d'écoute : l'accord est joué en arpège rapide par un petit synthétiseur de corde pincée (algorithme de Karplus-Strong en Web Audio), sans échantillon à télécharger.
- Chaque carte a un équivalent texte pour les lecteurs d'écran et affiche la notation compacte, par exemple `x32010`.
- En main de manche droite, le diagramme est en miroir.
- Priorité 2 : favoris, et enchaînement de deux accords avec le coût de transition.

### 8.5 Basse

Pour la basse, le dictionnaire montre l'arpège de l'accord (fondamentale, tierce, quinte, septième si elle existe, octave) dans une position, avec un doigté calculé par le moteur comme une ligne mélodique, sur un manche horizontal. Il propose aussi deux doubles cordes : fondamentale et quinte, fondamentale et dixième.

### 8.6 Résultats attendus pour le cas de référence

Profil : majeur retiré, pouce désactivé, main moyenne, guitare en accordage standard. Ces résultats servent de tests (section 11).

| Accord | Position | Doigté attendu |
| --- | --- | --- |
| Mi majeur | `022100` | Index en case 1 ; annulaire et auriculaire en case 2 |
| La majeur | `x02220` | Petit barré de l'index sur les cordes 4 à 2, ou index, annulaire, auriculaire |
| Ré majeur | `xx0232` | Petit barré de l'index en case 2 sur les cordes 3 à 1, annulaire en case 3 |
| Do majeur | `x32010` | Index en case 1, annulaire en case 2, auriculaire en case 3 |
| Sol majeur | `320003` | Index en case 2, annulaire et auriculaire en case 3 |
| Fa majeur | `xx3211` | Petit barré de l'index en case 1, annulaire en case 2, auriculaire en case 3 ; classée avant le grand barré `133211` |

## 9. Architecture technique

Le code est découpé en quatre couches qui ne se connaissent que dans un sens : interface, formats, moteur, audio. Le moteur ne dépend de rien, ce qui le rend testable en ligne de commande et réutilisable.

### 9.1 Arborescence

```text
adaptab/
  CLAUDE.md                  règles du projet pour Claude Code, résumé de ce document
  README.md                  présentation bilingue, installation, contribution
  LICENSE
  docs/
    SPEC.md                  ce document, exporté en Markdown
    engine-tuning.md         journal des ajustements de poids
  public/
    icons/                   icônes générées depuis brand/icon.svg
    demos/                   trois morceaux de démonstration en alphaTex
  brand/                     icon.svg, icon-maskable.svg, mark.svg, logo-light.svg, logo-dark.svg
  src/
    engine/                  TypeScript pur : aucun import du DOM, d'alphaTab ou de React
      types.ts  weights.ts  geometry.ts  hand.ts  shapes.ts  transitions.ts
      viterbi.ts  fallbacks.ts  chords.ts  voicings.ts  identify.ts  report.ts  index.ts
    formats/
      detect.ts  alphatab-adapter.ts  ascii-tab.ts  ascii-export.ts  chord-sheet.ts
    audio/
      tuner.ts  pluck.ts
    workers/
      engine.worker.ts
    state/
      profile.ts  settings.ts  library.ts
    i18n/
      fr.ts  en.ts  index.ts
    ui/
      app/  onboarding/  adapt/  tuner/  chords/  settings/
      components/            HandPicker, ChordDiagram, FretboardDiagram, Gauge, LevelMeter...
    styles/
      tokens.css  base.css  print.css
  tests/
    engine/  formats/  audio/  e2e/  fixtures/
  src-tauri/                 enveloppe native, ajoutée à la dernière étape
```

### 9.2 Règles

- **Moteur isolé.** `src/engine` s'exécute tel quel sous Node pour les tests. Une règle de lint interdit d'y importer autre chose que ses propres fichiers.
- **Calcul hors du fil principal.** L'adaptation et le dictionnaire tournent dans `engine.worker.ts`, avec des messages typés : identifiant de requête, progression, résultat, erreur. L'interface ne se fige jamais plus de 50 ms.
- **alphaTab chargé à la demande.** Il est importé dynamiquement à la première ouverture de l'onglet Adapter, par le greffon Vite officiel. Sa banque de sons n'est téléchargée qu'à la première lecture audio.
- **Aucun appel réseau à l'exécution**, hors fichiers statiques de l'application elle-même. Les polices Poppins et Inter sont embarquées (paquets `@fontsource`), pas chargées depuis un service tiers. Une politique de sécurité de contenu limite les sources à l'origine de l'application.
- **Hors ligne.** Le service worker met en cache l'application, les polices, les démonstrations et alphaTab ; la banque de sons est mise en cache après son premier chargement.
- **Navigation sans bibliothèque.** Quatre onglets pilotés par l'état et par le fragment d'URL (`#adapt`, `#tuner`, `#chords`, `#settings`).
- **Textes externalisés.** Aucune chaîne visible n'est écrite dans un composant : tout passe par `i18n`. La langue suit celle du système, modifiable dans Réglages.
- **Erreurs.** Une erreur de lecture de fichier ou de calcul affiche un message clair dans la langue de l'utilisateur et ne perd jamais le fichier importé.

### 9.3 Données conservées sur l'appareil

| Donnée | Stockage | Contenu |
| --- | --- | --- |
| Profil de main | `localStorage` | Main, doigts indisponibles, pouce, taille |
| Réglages | `localStorage` | Langue, thème, diapason, entrée audio, noms des notes |
| Bibliothèque (priorité 2) | IndexedDB | Fichier d'origine, niveau choisi, verrouillages, date |

Toute lecture ou écriture de stockage est protégée : si le stockage est indisponible, l'application fonctionne avec les valeurs par défaut.

### 9.4 Cibles et budgets

| Sujet | Cible |
| --- | --- |
| Navigateurs | Deux dernières versions de Chrome, Edge, Firefox et Safari ; Safari sur iOS à partir de 16.4 |
| Largeurs d'écran | Téléphone jusqu'à 599 px, tablette de 600 à 1 023 px, bureau à partir de 1 024 px |
| Poids du premier chargement | Au plus 250 ko compressés (250 000 octets) de JavaScript hors alphaTab |
| Premier affichage | Moins de 2 secondes sur un téléphone de milieu de gamme |
| Adaptation | Moins de 2 secondes pour 3 000 notes |
| Accordeur | Première mesure stable en moins de 500 ms après l'attaque de la corde |

## 10. Identité, interface et accessibilité

L'application s'appelle AdapTab, son signe est un médiator portant quatre bouts de doigts dont un reste vide, et sa palette vient de la guitare : vert Sherwood des vernis vintage, nacre des repères de touche, laiton des frettes. Les planches sont visibles sur le canevas [AdapTab : icône et logo](https://claude.ai/artifact/SoExFv5rd17SkLAe4RHA8P).

### 10.1 Nom

AdapTab se lit de la même façon en français et en anglais : adapter ou adapt, et tab pour tablature. Signature : « Play your way / Jouez à votre façon ». Aucune application ni marque de ce nom n'est ressortie de la recherche web faite pour ce document ; ce n'est pas une recherche d'antériorité, à faire auprès de l'INPI et de l'EUIPO avant toute publication en magasin.

### 10.2 Icône et logo

Le cercle vide est le deuxième bout de doigt dans l'icône. Dans l'application, le même dessin sert au choix du profil de main : le cercle vide se place sur le doigt indisponible. C'est le détail de signature d'AdapTab, à ne pas décliner en décoration ailleurs.

Source de `brand/icon.svg`, à recopier telle quelle :

```xml
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" role="img" aria-label="AdapTab">
  <!-- Fond : vert Sherwood, coins arrondis -->
  <rect width="1024" height="1024" rx="224" fill="#1E4A3D"/>
  <!-- Médiator : nacre -->
  <path d="M512 850 C440 850 250 520 250 370 C250 250 360 190 512 190 C664 190 774 250 774 370 C774 520 584 850 512 850 Z" fill="#EFE8DC"/>
  <!-- Quatre bouts de doigts : index, majeur (cercle vide), annulaire, auriculaire -->
  <circle cx="338" cy="440" r="46" fill="#1E4A3D"/>
  <circle cx="454" cy="388" r="36" fill="none" stroke="#1E4A3D" stroke-width="20"/>
  <circle cx="570" cy="388" r="46" fill="#1E4A3D"/>
  <circle cx="686" cy="440" r="46" fill="#1E4A3D"/>
</svg>
```

- `icon-maskable.svg` : le même dessin avec `rx="0"`, pour les icônes adaptatives.
- `mark.svg` : le médiator seul, cadré sur `viewBox="200 150 624 740"`.
- Logo : l'icône suivie du mot AdapTab en Poppins, « Adap » en graisse 500 et « Tab » en graisse 700, d'une seule couleur. Sur fond clair : icône complète et texte Encre verte. Sur fond Sherwood : médiator seul et texte Nacre.
- Les fichiers `logo-light.svg` et `logo-dark.svg` vectorisés sont fournis avec ce document. S'ils manquent dans le dépôt, Claude Code les régénère en convertissant le texte en tracés à partir des fichiers de police embarqués.
- Depuis `icon.svg`, générer les icônes de la PWA (192 et 512 px, version adaptative 512 px), l'icône iOS de 180 px, le favicon, puis les icônes Tauri avec la commande d'icônes de Tauri.

### 10.3 Palette

| Jeton CSS | Thème clair | Thème sombre | Usage |
| --- | --- | --- | --- |
| `--bg` | #F3F5F1 (Blanc cassé) | #0F1A16 | Fond de page |
| `--surface` | #FFFFFF | #16241F | Cartes, panneaux |
| `--surface-raised` | #E9EDE7 | #1E302A | Ligne active, champ |
| `--border` | #10261F à 14 % | #EFE8DC à 14 % | Filets |
| `--text` | #10261F (Encre verte) | #EFE8DC | Texte principal |
| `--text-secondary` | #3F4F48 | #B5C0B9 | Texte secondaire |
| `--text-muted` | #5C6B64 | #8E9B94 | Légendes, métadonnées |
| `--brand` | #1E4A3D (Sherwood) | #1E4A3D | En-tête, onglet actif, fond de marque |
| `--on-brand` | #EFE8DC (Nacre) | #EFE8DC | Texte et pictogrammes sur Sherwood |
| `--action` | #1E4A3D, texte Nacre | #EFE8DC, texte #10261F | Bouton principal |
| `--accent` | #8F6E33 (Laiton vieilli) | #C9A45C | Sélection, bordure active, doigt retiré, anneau de focus |
| `--accent-text` | #7A5C26 | #C9A45C | Liens et texte d'accent |
| `--accent-soft` | #EFE8DC | #1E302A | Fond d'un élément sélectionné |
| `--success` | #1F7A4D | #5CC08B | Corde juste |
| `--warning` | #A65300 | #F0A04B | Avertissement |
| `--danger` | #C0392B | #F1746A | Erreur, écrêtage |

Contrastes vérifiés par calcul : texte principal 14,5:1, texte secondaire 7,9:1, texte atténué 5,1:1, Nacre sur Sherwood 8,2:1, texte d'accent 5,7:1 sur le fond clair, accent sombre 7,6:1 sur le fond sombre. Le vert Sherwood ne sert jamais de texte sur le thème sombre (1,8:1). Le laiton est le seul accent : il couvre quelques pourcents de l'écran.

### 10.4 Marquage des changements dans la partition

Chaque type de changement a une couleur et une forme, pour rester lisible sans la couleur.

| Changement | Clair | Sombre | Forme |
| --- | --- | --- | --- |
| Redoigté (`refingered`) | #2F6FB0 | #7FB2E8 | Numéro de doigt cerclé |
| Déplacé (`moved`) | #7A4FB5 | #B79AE8 | Losange autour du chiffre de tablature |
| Octave (`octave`) | #0F7C7C | #5CC7C7 | Petit « 8 » en exposant |
| Note retirée (`removed`) | #A65300 | #F0A04B | Signe moins au-dessus du temps ; la note reste visible, barrée, dans la vue d'origine |
| Liaison retirée (`legatoRemoved`) | #5C6B64 | #8E9B94 | Petite croix à la place de la liaison |
| Non jouable (`unplayable`) | #C0392B | #F1746A | Cadre et pictogramme d'alerte |

Une légende reste affichée sous la partition, et un interrupteur masque tout le marquage. Mise en œuvre : utiliser les styles par élément d'alphaTab s'ils existent dans la version installée ; sinon superposer des marqueurs positionnés avec la table des emplacements que fournit le moteur de rendu d'alphaTab.

### 10.5 Règles d'interface

- Typographie : Poppins (500 et 700) pour les titres, Inter (400 et 600) pour le texte. Corps 16 px, texte secondaire 14 px, rien sous 13 px, chiffres à largeur fixe.
- Grille d'espacement de 4 px. Rayons : 10 px pour les contrôles, 16 px pour les cartes.
- Fonds neutres, filets fins, aucune ombre colorée, aucun dégradé, aucun émoji. Une seule famille d'icônes au trait, taille et épaisseur uniques.
- Un seul élément riche par écran : la partition dans Adapter, le cadran dans Accordeur, les diagrammes dans Accords. Tout le reste est discret.
- Mouvement : transitions de 150 à 200 ms sur la couleur et l'opacité, aucune animation en boucle, respect de la préférence système de réduction des animations.
- Textes : vouvoiement en français, phrases courtes, pas de point d'exclamation, pas de jargon. L'interface parle de « doigt indisponible » et de « profil de main », jamais de déficience.

### 10.6 Accessibilité

Niveau visé : WCAG 2.2 AA. Le public a par définition une main limitée, donc :

- toute l'application s'utilise d'une seule main et d'un seul doigt : aucune action n'exige un geste à deux doigts, un appui long ou un glisser précis sans alternative par bouton ;
- cibles tactiles d'au moins 44 px, 48 px pour les actions principales, navigation en bas d'écran sur téléphone ;
- tout est accessible au clavier, avec un anneau de focus visible de 2 px dans la couleur d'accent ;
- chaque diagramme, cadran et marquage a un équivalent texte ; aucun état ne repose sur la couleur seule ;
- le texte reste lisible agrandi à 200 %, et rien n'est limité dans le temps.

## 11. Tests et critères d'acceptation

Le développement est terminé quand les trois suites de tests passent, que les budgets de la section 9.4 sont tenus et que la recette manuelle de 11.5 est faisable de bout en bout. Les tests du moteur sont écrits avant le code du moteur.

### 11.1 Moteur (Vitest, sous Node)

| Test | Comportement attendu |
| --- | --- |
| Géométrie | Pour un diapason de 648 mm, les points d'appui des cases 1 à 4 valent 18,2, 53,5, 86,9 et 118,4 mm à 0,1 mm près |
| Doigt interdit | Sur 500 séquences aléatoires (lignes et accords), pour chaque profil à un doigt retiré et trois profils à deux doigts retirés, aucun doigt indisponible n'apparaît dans le résultat |
| Validité | Chaque forme produite passe `validateShape`, un vérificateur des contraintes 5.4 écrit indépendamment du générateur |
| Fidélité, niveau Doigtés seulement | Cordes et cases identiques à l'entrée |
| Fidélité, niveau Mêmes notes | L'ensemble des couples (instant, hauteur) est identique à l'entrée |
| Déterminisme | Deux exécutions donnent exactement le même résultat |
| Notes tenues | Une note tenue garde son placement jusqu'à sa fin |
| Main complète | Une ligne chromatique cases 1 à 4 sur une corde reçoit les doigts 1, 2, 3, 4 |
| Majeur retiré | La même ligne est jouable, sans doigt 2, sans note `unplayable` |
| Accords ouverts | Les six lignes du tableau 8.6 |
| Grand barré | `133211` au niveau Jouable avant tout : résultat jouable, basse et note du dessus conservées, notes retirées prises dans l'ordre de priorité 5.9 |
| Accord impossible | Un accord de 6 notes non jouable est réduit ; la basse, la note du dessus et la tierce sont conservées |
| Liaison | Un hammer-on impossible avec le profil devient `legatoRemoved`, jamais une note fausse |
| Verrouillage | Un placement verrouillé est respecté et les notes voisines se réorganisent autour |
| Basse | Avec l'annulaire retiré, une ligne en bas du manche est doigtée 1, 2, 4 |
| Performance | 3 000 notes adaptées en moins de 5 secondes sur la machine d'intégration continue |

Couverture de lignes de `src/engine` : au moins 85 %.

### 11.2 Formats

- Tablature texte : jeux d'essai à 6 lignes et à 4 lignes, cases à deux chiffres, accords en colonne, symboles `h`, `p`, `/`, `b`, `x`. L'export texte relu par l'analyseur redonne les mêmes notes.
- Grilles d'accords : distinction entre ligne d'accords et ligne de paroles, noms latins, format ChordPro.
- Adaptateur alphaTab : un morceau chargé, converti en `NoteEvent` puis réécrit sans changement garde les mêmes cordes et les mêmes cases (ce test verrouille la numérotation des cordes).
- Export Guitar Pro : un fichier exporté puis réimporté garde placements et doigtés.
- Les jeux d'essai sont écrits par Claude Code à partir de mélodies du domaine public et de suites d'accords génériques. Aucune tablature d'œuvre protégée n'entre dans le dépôt.

### 11.3 Accordeur

- Signaux de synthèse (fondamentale et cinq harmoniques décroissantes) pour chaque corde à vide de la guitare et de la basse, désaccordés de −30, −5, 0, +5 et +30 cents, avec un bruit blanc 20 dB sous le signal : erreur d'au plus 2 cents à partir de 80 Hz, d'au plus 5 cents en dessous.
- Fondamentale atténuée de 20 dB : en mode corde, la bonne note est toujours reconnue.
- Silence et bruit seul : aucune mesure affichée.

### 11.4 Parcours (Playwright, moteurs Chromium et WebKit)

1. Le premier lancement crée le profil ; il est retrouvé après rechargement.
2. Import d'une démonstration, adaptation au niveau Jouable avant tout : zéro note non jouable, aucun doigt 2 dans le résultat avec le profil de référence.
3. Bascule entre original et adapté, changement de niveau, export Guitar Pro et export texte non vides.
4. Collage d'une tablature texte : elle s'affiche et s'adapte.
5. Onglet Accords, Fa majeur : la première carte n'utilise pas le doigt 2 et possède son équivalent texte.
6. Accordeur alimenté par le faux périphérique audio de Chromium avec un fichier à 110 Hz : la note La s'affiche à moins de 3 cents.
7. Après une première visite, l'application se recharge sans réseau.
8. Parcours complet au clavier seul ; analyse d'accessibilité axe sans défaut grave.
9. Bascule français et anglais sur chaque écran.
10. Aucune barre de défilement horizontale en 390 × 844 et en 1 280 × 800.

### 11.5 Recette manuelle par Hervé

- [ ] Installer l'application depuis le navigateur du téléphone et de l'ordinateur
- [ ] Créer le profil : main gauche, majeur indisponible
- [ ] Importer un fichier Guitar Pro personnel et vérifier qu'aucun doigt 2 n'est demandé
- [ ] Jouer le résultat à la guitare sur 16 mesures et noter les passages inconfortables
- [ ] Exporter en Guitar Pro et rouvrir le fichier dans un autre lecteur
- [ ] Accorder la guitare au micro du téléphone, puis une basse par l'entrée de la carte son
- [ ] Consulter Fa majeur et Si mineur dans le dictionnaire et jouer la première position proposée
- [ ] Passer en mode avion et vérifier que tout fonctionne encore

### 11.6 Seuils de livraison

| Contrôle | Seuil |
| --- | --- |
| Compilation TypeScript stricte | Zéro erreur, aucun `any` dans `src/engine` |
| Tests unitaires et de parcours | 100 % de réussite |
| Lighthouse en émulation mobile | Application installable ; accessibilité au moins 95 ; performance au moins 85 |
| Budgets | Ceux de la section 9.4 |

## 12. Plan d'exécution pour Claude Code

Claude Code construit l'application en dix étapes, dans cet ordre, et ne passe à la suivante que lorsque les tests de l'étape en cours sont verts. Le moteur est construit et testé avant toute interface.

### 12.1 Étapes

1. **Préparation.** Lire ce document en entier. Initialiser le dépôt git. Écrire `CLAUDE.md` : commandes du projet, règles de la section 9.2, conventions de 12.2. Vérifier la présence des fichiers de `brand/`.
2. **Socle.** Projet Vite, React et TypeScript strict ; lint ; Vitest ; Playwright ; `tokens.css` avec la palette 10.3 en thèmes clair et sombre ; coquille à quatre onglets ; `i18n` français et anglais ; greffon PWA ; intégration continue (lint, tests, compilation).
3. **Moteur.** Écrire d'abord les tests de 11.1, puis `geometry`, `hand` avec `validateShape`, `shapes`, `transitions`, `viterbi`, `fallbacks`, `report`, puis `chords`, `identify`, `voicings`. Tous les tests de 11.1 passent.
4. **Formats.** Installer alphaTab, lire sa documentation et ses types ; écrire l'adaptateur et ses tests d'aller-retour ; analyseur et générateur de tablature texte ; analyseur de grilles d'accords ; les trois morceaux de démonstration.
5. **Onglet Adapter.** Import, choix de piste, calcul dans le Web Worker, affichage et lecture par alphaTab, marquage des changements, rapport, exports.
6. **Onglet Accords.** Sélecteurs, diagrammes, écoute, cas de la basse.
7. **Onglet Accordeur.** Chaîne audio, détection, modes, cadran, niveaux, tests de 11.3.
8. **Premier lancement et Réglages.** Assistant de profil, pages Conseils et À propos, thèmes, langue.
9. **Finition.** Hors ligne, budgets de performance, passe d'accessibilité, parcours de 11.4, puis les éléments de priorité 2 si tout est vert.
10. **Distribution.** Enveloppe Tauri, déploiement de la PWA, `README.md`, puis `docs/RELEASE-CHECK.md` : résultat mesuré de chaque seuil de 11.6, et liste de ce qui n'a pas été fait.

### 12.2 Règles de conduite

- Ne pas interrompre le travail pour poser une question. Toute décision non couverte par ce document est prise, puis consignée en une ligne dans `docs/DECISIONS.md`.
- Avant d'appeler une bibliothèque, lire ses types installés. Si une API décrite ici n'existe pas sous cette forme, s'adapter et le consigner.
- Un commit par unité de travail cohérente, messages en anglais au format des commits conventionnels.
- Ne jamais déclarer une étape terminée avec un test en échec, ne jamais désactiver un test, ne jamais abaisser un seuil. Un seuil non atteint est signalé dans `docs/RELEASE-CHECK.md` avec sa mesure et sa cause.
- Ne rien ajouter qui ne soit pas dans ce document : ni compte, ni télémétrie, ni service en ligne, ni dépendance à un service tiers à l'exécution.
- Ce que l'environnement ne permet pas de construire (application iOS sans Xcode, Android sans SDK) est préparé et documenté, jamais simulé.
- Tout texte visible existe en français et en anglais dès sa création.

### 12.3 Mise en route

1. Créer un dossier vide `adaptab`.
2. Exporter ce document en Markdown et l'enregistrer sous `adaptab/docs/SPEC.md`.
3. Copier les cinq fichiers SVG fournis dans `adaptab/brand/`.
4. Ouvrir Claude Code dans le dossier et coller la consigne ci-dessous.

```text
Lis docs/SPEC.md en entier avant d'écrire la moindre ligne : c'est le cahier des charges complet
d'AdapTab, une application web installable qui adapte les tablatures de guitare et de basse
pour une main de manche privée d'un ou plusieurs doigts.

Construis l'application complète en suivant la section 12 : les dix étapes dans l'ordre,
les règles de conduite de 12.2, sans me poser de question. Les fichiers de brand/ sont
l'identité visuelle validée : ne les redessine pas.

Commence par les tests du moteur (section 11.1), puis le moteur (section 5). N'écris aucune
interface avant que ces tests passent.

Quand tout est terminé, donne-moi :
1. la commande pour lancer l'application en local et l'adresse à ouvrir ;
2. le résultat des trois suites de tests ;
3. le contenu de docs/RELEASE-CHECK.md ;
4. la liste de ce qui reste à faire, avec la raison pour chaque point.
```

## 13. Distribution, licence, limites et évolutions

AdapTab est diffusée gratuitement par un simple lien web, installable sur les quatre systèmes sans passer par un magasin d'applications. Les installeurs natifs et les magasins viennent ensuite, si le besoin se confirme.

### 13.1 Canaux de diffusion

| Canal | Systèmes | Coût | Remarques |
| --- | --- | --- | --- |
| Application web installable, hébergée en statique | Windows, macOS, Android, iOS | 0 | Installation depuis le navigateur. Sur iOS, par le menu de partage de Safari, « Sur l'écran d'accueil ». C'est le canal de lancement |
| Installeurs de bureau Tauri, publiés avec le code source | Windows, macOS | 0 | Non signés, ils déclenchent un avertissement du système au premier lancement |
| Paquet Android Tauri, publié avec le code source | Android | 0 | Installation manuelle ; Google Play demande 25 USD une fois |
| App Store | iOS | 99 USD par an | Demande un Mac avec Xcode. Apple [exonère certaines organisations](https://developer.apple.com/support/fee-waiver), dont les associations à but non lucratif, sous conditions |

Pour les enveloppes Tauri, Claude Code prépare : la description d'usage du micro (`NSMicrophoneUsageDescription`) pour macOS et iOS ; les permissions `RECORD_AUDIO` et `MODIFY_AUDIO_SETTINGS` et l'acceptation des demandes de permission de la vue web pour Android, comme le décrit la [discussion Tauri sur le sujet](https://github.com/orgs/tauri-apps/discussions/12732) ; un flux d'intégration continue qui produit les installeurs Windows et macOS et le paquet Android à chaque version. Si le micro ne fonctionne pas dans une enveloppe mobile, l'application web reste le canal mobile.

### 13.2 Licence

Le code est publié sous licence GPL-3.0-or-later : toute version dérivée doit rester libre et ouverte, ce qui correspond à l'objectif de gratuité. L'alternative est la licence MIT, plus simple, mais qui autorise une reprise fermée et payante. Ce choix revient à Hervé et mérite l'avis d'un juriste ; la compatibilité avec la licence MPL-2.0 d'alphaTab est à confirmer à cette occasion. La page À propos liste les licences des composants : alphaTab (MPL-2.0), ses polices musicales (SIL Open Font License), sa banque de sons (Apache 2.0), pitchy (0BSD), Poppins et Inter.

AdapTab n'héberge et ne distribue aucune tablature : elle traite sur l'appareil les fichiers que l'utilisateur possède.

### 13.3 Limites connues

- Le modèle de main est une heuristique. Les écarts et les poids de la section 5 sont des valeurs de départ, à régler avec de vrais guitaristes ; le confort varie d'une personne à l'autre.
- Un doigt raide qui reste tendu peut gêner les doigts voisins ou toucher les cordes. Le moteur ne modélise pas cette gêne.
- Une tablature texte ne contient pas le rythme : l'adaptation y est moins fine et la partition n'est pas affichée.
- Un accord réduit ne sonne pas comme l'original. Le rapport le signale, il ne le masque pas.
- La précision de l'accordeur dépend du micro, surtout pour les notes graves de la basse sur un téléphone.
- À la livraison, l'application n'a été essayée par aucun utilisateur concerné en dehors de la recette de 11.5.
- L'application ne donne aucun avis médical.

### 13.4 Évolutions après la version 1

| Évolution | Intérêt |
| --- | --- |
| Suggestion d'accordage et de capo | Évaluer le morceau en Drop D, accordages ouverts et capo de 1 à 7, et proposer la configuration qui réduit le plus la difficulté |
| Doigt « limité » | Un doigt utilisable en appui ou en petit barré mais pas en jeu rapide, comme chez Django Reinhardt |
| Étalonnage personnel | Mesurer les écarts réels de l'utilisateur sur son manche et remplacer le tableau de 5.4 |
| Jeu au bottleneck | Proposer une version slide en accordage ouvert, le tube enfilé sur le doigt raide |
| Main qui attaque les cordes | Profils pour un doigt indisponible côté médiator ou jeu aux doigts |
| Autres instruments | Ukulélé, banjo, mandoline : il suffit d'un tableau d'accordage et d'un diapason |
| Formats | Export MusicXML, import PowerTab |
| Traductions | Autres langues par contribution |

## 14. Sources

Pages consultées le 12 décembre 2026. Les valeurs chiffrées du modèle de main (section 5) et les seuils de test sont des choix de conception, pas des données publiées.

| Sujet | Source | Auteur ou éditeur, date |
| --- | --- | --- |
| Accords à 3 et 4 notes de Django Reinhardt | [Django gypsy jazz chords](https://www.premierguitar.com/lessons/acoustic-lessons/django-gypsy-jazz-chords?rebelltitem=5) | Premier Guitar |
| Analyse de mouvement de la main de Django | [Notice PubMed 24570018](https://www.pubmed.gov/24570018/) | Prosthetics and Orthotics International, 2014 |
| Adaptations de Tony Iommi | [Tony Iommi](https://en.wikipedia.org/wiki/Tony_Iommi) | Wikipedia |
| Témoignages de guitaristes au doigt manquant | [Playing guitar with a missing finger](https://www.thegearpage.net/board/index.php?threads/playing-guitar-with-a-missing-finger-digit.1811759/) | Forum The Gear Page |
| Majeur raide après une blessure au tendon | [Damaged fret hand](https://www.acousticguitarforum.com/forums/showthread.php?t=245483) | Acoustic Guitar Forum, 2012 |
| Adaptations en cas de blessure de la main | [Playing guitar with hand injuries](https://guitarwiz.app/articles/playing-guitar-with-hand-injuries/) | GuitarWiz |
| Algorithme de doigté par programmation dynamique | [An Algorithm for Optimal Guitar Fingering](https://www.csc.kth.se/utbildning/kth/kurser/DD143X/dkand13/Group7Anders/final/Vladimir.Grozman.Christopher.Norman.report.pdf) | V. Grozman et C. Norman, KTH |
| Historique des approches, de Sayegh à Viterbi | [MIDI-to-Tab](https://arxiv.org/html/2408.05024) | arXiv 2408.05024 ; résumé lu, page complète non ouverte |
| alphaTab : formats, licence, greffon Vite | [Dépôt CoderLine/alphaTab](https://www.github.com/CoderLine/alphaTab) | CoderLine |
| alphaTab : présentation et rendu | [Introduction](https://alphatab.net/docs/introduction) | CoderLine |
| alphaTab : export | [Export Data Model](https://alphatab.net/docs/guides/exporter) | CoderLine |
| alphaTab : doigté d'une note | [Référence Note](https://www.alphatab.net/docs/reference/types/model/note) | CoderLine |
| pitchy : méthode de McLeod | [Dépôt ianprime0509/pitchy](https://github.com/ianprime0509/pitchy) | Ian Johnson |
| Limite de la FFT pour les notes graves | [Why your Web Audio tuner sucks at low notes](https://dev.to/sendotltd/why-your-web-audio-tuner-sucks-at-low-notes-and-what-to-use-instead-of-fft-391h) | SEN LLC, dev.to |
| Tauri 2 : systèmes pris en charge, version | [Tauri](<https://en.wikipedia.org/wiki/Tauri_(software_framework)>) | Wikipedia |
| Micro dans une application Tauri Android | [Discussion 12732](https://github.com/orgs/tauri-apps/discussions/12732) | Message communautaire, à vérifier |
| Capacités des applications web sur iOS | [iOS PWA Compatibility](https://firt.dev/notes/pwa-ios/) | Maximiliano Firtman |
| Import PowerTab et TablEdit | [Guitar Pro 8, import](https://www.guitar-pro.com/docs/gp8/import-export/import/import-musicxml-powertab-tabledit) | Arobas Music |
| Tarif du programme développeur Apple | [Membership details](https://developer.apple.com/programs/whats-included/?product=WM) et [exonération](https://developer.apple.com/support/fee-waiver) | Apple |
| Tarif Google Play | [How much does it cost to publish an app](https://www.choicely.com/tutorials/how-much-does-it-cost-to-publish-an-app) | Choicely, juillet 2026 |
